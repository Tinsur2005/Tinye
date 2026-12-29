import { createInput } from "@formkit/vue";
import { definePlugin } from "@halo-dev/ui-shared";
import { defineAsyncComponent, markRaw } from "vue";
import TinyeDependencyWidget from "./components/TinyeDependencyWidget.vue";
import DependencyView from "./views/DependencyView.vue";
import UcRedirect from "./uc/UcRedirect.vue";
import "./style.css";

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
    {
      path: "/comments",
      name: "CommentsRoot",
      component: UcRedirect,
      props: { tab: "comments" },
    },
    {
      path: "/privacy",
      name: "PrivacyRoot",
      component: UcRedirect,
      props: { tab: "privacy" },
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
    },
});