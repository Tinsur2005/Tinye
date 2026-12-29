<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

interface IconOption {
  label: string;
  value: string;
  icon?: string;
}

const props = defineProps<{
  context: Record<string, any>;
}>();

const root = ref<HTMLElement | null>(null);
const open = ref(false);

const options = computed<IconOption[]>(() => {
  const raw =
    props.context?.options ??
    props.context?.attrs?.options ??
    props.context?.node?.props?.options;
  return Array.isArray(raw) ? raw : [];
});

const currentValue = computed(() => {
  const value = props.context?._value ?? props.context?.value ?? "";
  return value == null ? "" : String(value);
});

const selected = computed(
  () =>
    options.value.find(option => String(option.value) === currentValue.value) ??
    options.value[0]
);

const label = computed(
  () => props.context?.label ?? props.context?.node?.props?.label ?? ""
);

const help = computed(
  () => props.context?.help ?? props.context?.node?.props?.help ?? ""
);

function selectOption(option: IconOption) {
  props.context?.node?.input(option.value);
  open.value = false;
}

function toggle() {
  open.value = !open.value;
}

function onDocumentClick(event: MouseEvent) {
  if (!root.value || root.value.contains(event.target as Node)) return;
  open.value = false;
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") open.value = false;
}

onMounted(() => {
  document.addEventListener("click", onDocumentClick);
  document.addEventListener("keydown", onDocumentKeydown);
});

onBeforeUnmount(() => {
  document.removeEventListener("click", onDocumentClick);
  document.removeEventListener("keydown", onDocumentKeydown);
});
</script>

<template>
  <div ref="root" class="tinye-icon-select">
    <label v-if="label" class="tinye-icon-select__label">{{ label }}</label>
    <div class="tinye-icon-select__control">
      <button
        type="button"
        class="tinye-icon-select__trigger"
        :class="{ 'is-open': open }"
        :aria-expanded="open"
        aria-haspopup="listbox"
        @click="toggle"
      >
        <span class="tinye-icon-select__value">
          <img
            v-if="selected?.icon"
            :src="selected.icon"
            alt=""
            class="tinye-icon-select__selected-icon"
          />
          <span class="tinye-icon-select__selected-label">{{ selected?.label ?? "不显示" }}</span>
        </span>
        <svg
          class="tinye-icon-select__arrow"
          :class="{ 'is-open': open }"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      <div v-if="open" class="tinye-icon-select__menu" role="listbox">
        <button
          v-for="option in options"
          :key="option.value"
          type="button"
          class="tinye-icon-select__option"
          :class="{
            'is-selected': String(option.value) === String(selected?.value),
            'is-no-icon': !option.icon,
          }"
          role="option"
          :aria-selected="String(option.value) === String(selected?.value)"
          @click.stop="selectOption(option)"
        >
          <img
            v-if="option.icon"
            :src="option.icon"
            alt=""
            class="tinye-icon-select__option-icon"
          />
          <span>{{ option.label }}</span>
        </button>
      </div>
    </div>
    <p v-if="help" class="tinye-icon-select__help">{{ help }}</p>
  </div>
</template>