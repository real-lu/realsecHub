<template>
    <div class="fav">
    <img v-if="!failed" :src="src" alt="" class="fav-img" @error="failed = true" />
    <span v-else class="fav-letter">{{ letter }}</span>
  </div>
</template>

<script lang="ts" setup>
/** favicon 展示：加载失败降级为首字母方块，不留破图。 */
import { computed, ref, watch } from 'vue'

const props = defineProps<{ src: string; name: string }>()
const failed = ref(false)

watch(
  () => props.src,
  () => {
    failed.value = false
  }
)

const letter = computed(() => props.name.trim().charAt(0).toUpperCase() || '?')
</script>

<style scoped>
.fav {
  width: 32px;
  height: 32px;
  border-radius: var(--radius);
  overflow: hidden;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.fav-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.fav-letter {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--n-3);
  font-size: 15px;
  font-weight: 600;
  color: var(--n-9);
}
</style>
