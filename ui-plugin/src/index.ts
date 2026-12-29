import { definePlugin } from "@halo-dev/ui-shared";
import { IconPlug } from "@halo-dev/components";
import { markRaw } from "vue";
import TinyeDependencyWidget from "./components/TinyeDependencyWidget.vue";
import DependencyView from "./views/DependencyView.vue";
import UcRedirect from "./uc/UcRedirect.vue";
import "./style.css";

export default definePlugin({
  components: {},
  routes: [
    {
      parentName: "Root",
      route: {
        path: "/tinye/dependencies",
        name: "TinyeDependencies",
        component: DependencyView,
        meta: {
          title: "Tinye 必需插件检查",
          searchable: true,
          permissions: [],
          menu: {
            name: "必需插件检查",
            group: "dashboard",
            icon: markRaw(IconPlug),
            priority: 10,
          },
        },
      },
    },
  ],
  ucRoutes: [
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
  ],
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
    "console:dashboard:widgets:internal:quick-action:item:create": () => {
      return [
        {
          id: "tinye-plugin-check",
          icon: markRaw(IconPlug),
          title: "必需插件检查",
          route: { name: "TinyeDependencies" },
        },
      ];
    },
  },
});