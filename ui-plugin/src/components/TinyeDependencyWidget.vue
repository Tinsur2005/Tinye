<script lang="ts" setup>
import { VAlert, VButton } from "@halo-dev/components";
import { useRouter } from "vue-router";
import { REQUIRED_PLUGINS, usePluginCheck } from "../plugins";

defineProps<{
  editMode?: boolean;
  previewMode?: boolean;
  config?: Record<string, unknown>;
}>();

const router = useRouter();
const { loading, error, missing } = usePluginCheck();

function goPlugins() {
  void router.push("/plugins");
}
</script>

<template>
  <WidgetCard v-bind="$attrs">
    <template #title>
      <div class="tinye-dependency-widget__title">Tinye 必需插件检查</div>
    </template>
    <div class="tinye-dependency-widget">
      <p v-if="loading" class="tinye-dependency-widget__loading">正在检查必需插件…</p>
      <VAlert
        v-else-if="error"
        color="warning"
        variant="outline"
        :closable="false"
        title="无法确认插件状态"
        :description="error"
      />
      <VAlert
        v-else-if="missing.length"
        color="danger"
        variant="outline"
        :closable="false"
        :title="`必须的插件未安装（${missing.length} 个）`"
        :description="`缺少：${missing.map(plugin => plugin.displayName).join('、')}。未安装或未启用时，对应页面和功能无法使用。`"
      >
        <template #actions>
          <VButton size="sm" color="danger" @click="goPlugins">前往插件管理</VButton>
        </template>
      </VAlert>
      <VAlert
        v-else
        color="success"
        :closable="false"
        title="必需插件均已安装并启用"
        :description="`${REQUIRED_PLUGINS.map(plugin => plugin.displayName).join('、')} 运行正常。`"
      />
    </div>
  </WidgetCard>
</template>