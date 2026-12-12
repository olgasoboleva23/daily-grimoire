// A dashboard waits for each refreshing widget and chart in this tab.
import { inject, onScopeDispose } from "vue";

export function useDashboardLoad() {
  const pending = inject("dashboardLoads", null);
  const key = Symbol();
  const finish = () => pending?.delete(key);

  onScopeDispose(finish);
  return {
    start(refresh) { if (refresh || pending?.size) pending?.add(key); },
    finish,
  };
}
