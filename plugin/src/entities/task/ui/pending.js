// Pending row actions outlive a redraw or a page change. Unloading the plugin cancels them.
import { reactive, shallowReactive } from "vue";
import { say } from "#/shared/ui/notice.js";

export const pendingTasks = shallowReactive(new Map());

export function deferTaskAction(key, label, apply) {
  if (pendingTasks.has(key)) return;
  const end = Date.now() + 8000;
  const item = reactive({ label, seconds: 8, cancel });
  pendingTasks.set(key, item);
  const clock = window.setInterval(() => {
    item.seconds = Math.max(1, Math.ceil((end - Date.now()) / 1000));
  }, 1000);
  const timer = window.setTimeout(async () => {
    window.clearInterval(clock);
    item.seconds = 0;
    try {
      await apply();
    } catch (error) {
      say(error.message ?? String(error));
    } finally {
      pendingTasks.delete(key);
    }
  }, 8000);

  function cancel() {
    if (!item.seconds) return;
    window.clearTimeout(timer);
    window.clearInterval(clock);
    pendingTasks.delete(key);
  }
}

export function cancelPendingTaskActions() {
  for (const item of pendingTasks.values()) item.cancel();
}
