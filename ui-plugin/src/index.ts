import { createInput } from "@formkit/vue";
import { definePlugin } from "@halo-dev/ui-shared";
import { defineAsyncComponent, markRaw } from "vue";
import TinyeDependencyWidget from "./components/TinyeDependencyWidget.vue";
import DependencyView from "./views/DependencyView.vue";
import UcRedirect from "./uc/UcRedirect.vue";
import "./style.css";

async function readTakeoverUserCenter() {
  if (!window.location.pathname.startsWith("/uc")) return true;
  try {
    const response = await fetch("/", {
      credentials: "same-origin",
      headers: { Accept: "text/html" },
      cache: "no-store",
    });
    if (!response.ok) return true;
    const html = await response.text();
    const doc = new DOMParser().parseFromString(html, "text/html");
    const content = doc
      .querySelector('meta[name="tinye-auth-settings"]')
      ?.getAttribute("content") || "";
    const settings: Record<string, string> = {};
    content.split(";").forEach((item) => {
      const index = item.indexOf("=");
      if (index < 0) return;
      settings[item.slice(0, index).trim()] = item.slice(index + 1).trim();
    });
    return settings.user_center !== "0";
  } catch {
    return true;
  }
}

const takeoverUserCenter = await readTakeoverUserCenter();

export default definePlugin({
  components: {},
  formkit: {
    inputs: {
      tinyeIconSelect: createInput(
        defineAsyncComponent(() => import("./components/TinyeIconSelect.vue"))
      ),
    },
  },
  routes: [
    {
      parentName: "Root",
      route: {
        path: "/tinye/dependencies",
        name: "TinyeDependencies",
        component: DependencyView,
        meta: {
          title: "Tinye 功能插件检查",
          searchable: true,
          permissions: [],
        },
      },
    },
  ],
  ucRoutes: takeoverUserCenter
    ? [
        {
          path: "/",
          name: "Root",
          component: UcRedirect,
          children: [
            {
              path: ":pathMatch(.*)*",
              name: "TinyeUcCatchAll",
              component: UcRedirect,
            },
          ],
        },
        {
          path: "/profile",
          name: "TinyeUcProfile",
          component: UcRedirect,
        },
        {
          path: "/posts",
          name: "PostsRoot",
          component: UcRedirect,
          props: { tab: "home" },
        },
        {
          path: "/notifications",
          name: "NotificationsRoot",
          component: UcRedirect,
          props: { tab: "notifications" },
        },
      ]
    : [],
  extensionPoints: {
    "console:dashboard:widgets:create": () => {
      return [
        {
          id: "tinye-required-plugins",
          component: markRaw(TinyeDependencyWidget),
          group: "Tinye",
          defaultSize: {
            w: 6,
            h: 4,
            minW: 3,
            minH: 3,
            maxW: 12,
            maxH: 10,
          },
        },
      ];
    },
    },
});