import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import { getNetworkStateAsync } from "expo-network";
import { getUser } from "./secure-store";
import { synchronize } from "./sync";

const TASK_NAME = "sems-polling-agent-sync";

if (!TaskManager.isTaskDefined(TASK_NAME)) {
  TaskManager.defineTask(TASK_NAME, async () => {
    try {
      const user = await getUser<{ roles?: string[] }>();
      if (!user?.roles?.includes("POLLING_UNIT_AGENT")) return BackgroundTask.BackgroundTaskResult.Success;
      const network = await getNetworkStateAsync();
      if (!(network.isInternetReachable ?? network.isConnected)) return BackgroundTask.BackgroundTaskResult.Success;
      const result = await synchronize();
      return result.failed > 0 ? BackgroundTask.BackgroundTaskResult.Failed : BackgroundTask.BackgroundTaskResult.Success;
    } catch (error) {
      console.warn("Background sync did not complete", error);
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

export async function registerBackgroundSync(): Promise<void> {
  if (!(await TaskManager.isAvailableAsync())) return;
  if ((await BackgroundTask.getStatusAsync()) !== BackgroundTask.BackgroundTaskStatus.Available) return;
  if (!(await TaskManager.isTaskRegisteredAsync(TASK_NAME))) {
    await BackgroundTask.registerTaskAsync(TASK_NAME, { minimumInterval: 15 });
  }
}

export async function unregisterBackgroundSync(): Promise<void> {
  if (await TaskManager.isTaskRegisteredAsync(TASK_NAME)) {
    await BackgroundTask.unregisterTaskAsync(TASK_NAME);
  }
}
