import { stopThemeWatch } from "./shared/kit.ts";
import { initLanguage, langOf, type Env } from "./shared/lang.ts";
import { DomainModel } from "./state.ts";
import { view } from "./views.ts";
import { widgetView } from "./widget.ts";

export function createDashboard() {
  const model = new DomainModel();
  function configure(env: Env) {
    let token = "";
    try {
      token = $metrix.secret("token");
    } catch {
      // Metrix.Bar throws when no key has been configured.
    }
    model.configure(token, langOf(env));
  }
  return {
    scheduled(env: Env) {
      configure(env);
      return model.refresh();
    },
    render(env: Env) {
      configure(env);
      return {
        tray: {
          icon: "ri:link",
          title: "",
          error: model.trayError,
          tooltip: "Domain.Pizza",
          menu: [
            {
              id: "open-domain-pizza",
              icon: "ri:external-link-line",
              label: "Domain.Pizza",
              onClick: () => $metrix.openURL("https://domain.pizza"),
            },
          ],
        },
        panel: view(model),
        widget: widgetView(model),
      };
    },
    async event(
      name: string,
      payload?: {
        type?: string;
        id?: string;
        inputs?: Env["inputs"];
        text?: string;
        truncated?: boolean;
        items?: { url?: string }[];
      },
    ) {
      if (
        (name === "selection-action" || name === "share-action") &&
        payload?.id === "preview-domain"
      ) {
        configure({ inputs: payload.inputs ?? {} });
        const url = name === "selection-action" ? payload.text : payload.items?.[0]?.url;
        if (!url || payload.truncated || model.busy) return;
        model.home();
        model.preview(url);
        if (name === "share-action") await $metrix.panel?.open?.().catch(() => {});
        return;
      }
      if (name !== "lifecycle") return;
      if (payload?.type === "start") await initLanguage();
      if (payload?.type === "stop") {
        model.stop();
        stopThemeWatch();
      }
    },
  };
}
export default createDashboard();
