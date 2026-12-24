<script lang="ts" setup>
import { VAlert, VButton, VCard, VPageHeader } from "@halo-dev/components";
import { useRouter } from "vue-router";
import { REQUIRED_PLUGINS, usePluginCheck } from "../plugins";

const router = useRouter();
const { loading, error, missing, refreshed, refresh } = usePluginCheck();

function goPlugins() {
  void router.push("/plugins");
}
</script>

<template>
  <div class="tinye-dependencies">
    <VPageHeader title="Tinye 必需插件检查" subtitle="检查主题依赖的插件是否已安装并正常启动">
      <template #actions>
        <VButton size="sm" :loading="loading" @click="refresh">重新检查</VButton>
        <VButton v-if="!loading && missing.length" size="sm" color="primary" @click="goPlugins">
          前往插件管理
        </VButton>
      </template>
    </VPageHeader>

    <div class="tinye-dependencies__body">
      <VAlert
        v-if="error"
        color="warning"
        variant="outline"
        :closable="false"
        title="无法读取插件状态"
        :description="error"
      />
      <template v-else>
        <VAlert
          v-if="!loading && missing.length"
          color="danger"
          variant="outline"
          :closable="false"
          :title="`必须的插件未安装（${missing.length} 个）`"
          description="以下插件是 Tinye 主题运行所必需的，请先安装并启用，否则对应页面和功能将无法使用。"
        />
        <VAlert
          v-else-if="!loading"
          color="success"
          :closable="false"
          title="必需插件均已安装并启用"
          description="Tinye 主题依赖的插件运行正常。"
        />

        <VCard title="插件依赖列表">
          <div class="tinye-dependency-list">
            <div v-for="plugin in REQUIRED_PLUGINS" :key="plugin.name" class="tinye-dependency-item">
              <div class="tinye-dependency-item__main">
                <div class="tinye-dependency-item__name">
                  {{ plugin.displayName }}
                  <code>{{ plugin.name }}</code>
                </div>
                <div class="tinye-dependency-item__desc">{{ plugin.purpose }}</div>
              </div>
              <span v-if="loading" class="tinye-dependency-badge">检查中…</span>
              <span
                v-else-if="missing.some(item => item.name === plugin.name)"
                class="tinye-dependency-badge tinye-dependency-badge--danger"
              >
                必须安装 · 未安装或未启用
              </span>
              <span v-else class="tinye-dependency-badge tinye-dependency-badge--success">
                已安装并启用
              </span>
            </div>
          </div>
        </VCard>

        <p v-if="refreshed" class="tinye-dependencies__time">上次检查：{{ refreshed }}</p>
      </template>
    </div>
  </div>
</template>