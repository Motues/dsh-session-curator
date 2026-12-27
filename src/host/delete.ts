/**
 * 危险操作：**物理删除**（不可恢复）。
 *
 * 为什么不再是"软删除到回收站"：回收站与归档在做同一件事（把会话从侧边栏藏起来、之后还能
 * 找回来），而归档是 DSH 自带的机制、不动磁盘、随时可逆。所以删除就做成**真正的删除**：
 * 删掉 `<DSH_HOME>/sessions/<slug>/<sessionId>/` 与它的投影缓存，不可撤销。想留退路的
 * 用户在确认弹窗里会被明确提示改用归档。
 *
 * DSH 0.4.0 起官方 `workspaceRegistry.deleteSession()` 接管了删除：它会先停掉相关工作、
 * 等持有者释放写锁，再删掉根会话及子会话 / 侧对话，并清掉持久化、归档、置顶和工作区记账
 * （`workspace/session-deleted` 也会据此发出）。插件在 0.4+ 优先调用它，不再自己碰目录与
 * 记账；但「正在运行 / 当前正在使用」仍由插件在调用前拒绝，保持本插件一贯的保护承诺。
 *
 * 0.3 及更早没有 `deleteSession()`，走下面的旧实现。旧实现里顺序不能随便改
 * （与更早的 `purge` 同一条教训）：**先把记账清干净，再删目录**。
 *   - `archivedSessionIds` / `pinnedSessionIds` 是持久化的集合，删除后还留着 id 就是一条
 *     "DSH 一直以为它归档着、界面上又找不到"的永久幽灵；
 *   - 工作区记账（`sessionIds`）同样要摘掉，否则侧边栏的"未分组"里会留一条点不开的幽灵行；
 *   - 目录最后删。万一 `rm` 失败（占用 / 权限），这一项在 `results[]` 里报失败，会话还在
 *     磁盘上，只是已经被取消归档 —— 用户仍然看得到它，可以重试，不会凭空丢数据。
 *
 * 正在跑的会话与**当前正在使用的会话**一律拒绝删除：前者由官方的
 * `workspace/session-activity` 判定（与官方归档同一条判据），后者是
 * `process.env.DSH_SESSION_ID`。
 *
 * 目录删掉之后还要发一条 `api-session/removed`（`host.announceRemoved()`）：侧边栏那份
 * 会话清单是客户端连接时拉的快照，宿主删目录它不会自己更新。删除又会先取消归档、再摘
 * 工作区记账 —— 归档集合一摘，旧行重新可见；工作区记账一摘，它就被 `groupByWorkspace()`
 * 收进 **未分组**。这条事件是 DSH 自己 `session/disposed` 也在用的移除 relay，客户端收到
 * 即从清单里删掉该行（详见 `session-manager.ts` 的 `announceRemoved()`）。
 */
import { promises as fsp } from "node:fs";
import { messageOf } from "./fs-utils.js";
import { projCacheFile } from "./paths.js";
import type { WorkspaceLike, WorkspaceRegistryLike } from "./context.js";
import type { ItemAction, SessionDirInfo } from "./session-manager.js";
import type { MutationResult } from "../shared/protocol.js";

/** `delete` 需要的那部分管理器能力（避免两个模块互相 import 值）。 */
export interface DeleteHost {
	readonly registry: WorkspaceRegistryLike;
	each(ids: string[], action: ItemAction): Promise<MutationResult>;
	scanSessionDirs(): Promise<Map<string, SessionDirInfo>>;
	findWorkspaceOf(sessionId: string): WorkspaceLike | undefined;
	sessionActivity(sessionId: string): Promise<unknown[]>;
	/** 通知客户端把这一行从侧边栏清单里去掉（见文件头）。 */
	announceRemoved(sessionId: string): void;
}

/**
 * 逐项物理删除：会话目录 + 投影缓存，并把归档 / 置顶 / 工作区三处记账清干净。
 *
 * 单项失败只留在 `results[]` 里，不影响其余项（`each()` 的语义）。
 */
export async function deleteSessions(host: DeleteHost, ids: string[]): Promise<MutationResult> {
	const dirs = await host.scanSessionDirs();
	return host.each(ids, async (sessionId) => {
		const steps: string[] = [];
		if (sessionId === process.env.DSH_SESSION_ID) {
			throw new Error("这是当前正在使用的会话，不能删除");
		}
		const activity = await host.sessionActivity(sessionId);
		if (activity.length > 0) throw new Error("会话正在运行，请先停止它");
		const info = dirs.get(sessionId);
		if (!info) throw new Error("找不到会话日志目录（可能已被删除）");

		// DSH 0.4+：官方删除负责写锁、停活动、级联子会话与全部登记清理；
		// 插件只保留自己的前置拒绝规则，以及官方不负责的客户端通知 / 投影缓存清理。
		const officialDelete = host.registry.deleteSession;
		if (typeof officialDelete === "function") {
			const deleted = await officialDelete.call(host.registry, sessionId);
			const gone = Array.isArray(deleted) ? deleted.filter((id): id is string => typeof id === "string" && id !== "") : [];
			// 官方方法成功返回删除集合（root 在前）；返回值异常时至少把根本身的完成当成功，
			// 不能因为通知阶段拿不到子 id 就把已经完成的物理删除报成失败。
			if (!gone.includes(sessionId)) gone.unshift(sessionId);
			steps.push("delete");
			for (const id of gone) {
				// 官方删除只发 `workspace/session-deleted`，客户端侧边栏快照仍要这条 relay 才掉行。
				host.announceRemoved(id);
				steps.push(id === sessionId ? "removed" : `removed:${id}`);
				try {
					await fsp.rm(projCacheFile(id), { force: true });
					steps.push(id === sessionId ? "projcache" : `projcache:${id}`);
				} catch {
					// 缓存删不掉不影响会话本身
				}
			}
			return steps;
		}

		// ── DSH 0.2 / 0.3：没有官方删除接口时的旧实现 ───────────────────────
		// 三处记账先清：见文件头"顺序不能随便改"。
		if (host.registry.archivedSessionIds.includes(sessionId)) {
			await host.registry.unarchiveSession(sessionId);
			steps.push("unarchive");
		}
		if (host.registry.pinnedSessionIds.includes(sessionId)) {
			await host.registry.unpinSession(sessionId);
			steps.push("unpin");
		}
		const workspace = host.findWorkspaceOf(sessionId);
		if (workspace) {
			try {
				if (typeof workspace.detachSession === "function") {
					await workspace.detachSession(sessionId);
					steps.push("detach");
				}
			} catch (error) {
				// 摘不掉记账不该阻止删除：目录没了之后 DSH 自己也会把它清掉。
				steps.push(`detach-failed:${messageOf(error)}`);
			}
		}

		// 会话目录整个删掉（这是唯一不可逆的一步）。
		await fsp.rm(info.dir, { recursive: true, force: true });
		steps.push("delete");

		// 删成功之后才通知客户端（失败时清单保持原样，用户还能重试）；先于投影缓存，
		// 让侧边栏尽早掉行 —— 缓存删不掉不影响这条通知。
		host.announceRemoved(sessionId);
		steps.push("removed");

		// 投影缓存是 DSH 自己的文件（`storages/session_projcache/sessions/<id>.json`）：
		// 会话都没了，留着一份标题 / cwd 的缓存只会在下次重建列表时对不上。
		try {
			await fsp.rm(projCacheFile(sessionId), { force: true });
			steps.push("projcache");
		} catch {
			// 缓存删不掉不影响会话本身
		}
		return steps;
	});
}
