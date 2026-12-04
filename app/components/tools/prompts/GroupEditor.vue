<template>
  <Dialog v-model:open="modelOpen">
    <DialogContent class="sm:max-w-[560px]">
      <DialogHeader>
        <DialogTitle>{{ editing ? '编辑集' : '新建提示词集' }}</DialogTitle>
        <DialogDescription>
          集是同一主题多阶段提示词的聚合（如「开发 · 前置准备 / 编码中 / 复盘」），集内每阶段都可独立整理格式。
        </DialogDescription>
      </DialogHeader>

      <div class="form">
        <div class="field">
          <label class="f-label" for="g-name">集名称 *</label>
          <Input id="g-name" v-model="form.name" placeholder="如：开发流程提示词" maxlength="120" />
        </div>

        <div class="field">
          <label class="f-label" for="g-desc">描述</label>
          <Input id="g-desc" v-model="form.description" placeholder="一句话说明用途（可选）" maxlength="500" />
        </div>

        <div class="field">
          <label class="f-label" for="g-tags">标签（逗号分隔）</label>
          <Input id="g-tags" v-model="form.tagsInput" list="group-tag-options" placeholder="如：开发, 流程" />
          <datalist id="group-tag-options">
            <option v-for="t in existingTags" :key="t" :value="t" />
          </datalist>
          <div v-if="formTags.length" class="form-chips">
            <span v-for="t in formTags" :key="t" class="form-chip" :class="{ new: isNewTag(t) }">
              {{ t }}<span v-if="isNewTag(t)" class="new-dot">新</span>
              <button class="chip-x" aria-label="移除标签" @click="removeFormTag(t)">×</button>
            </span>
          </div>
        </div>
      </div>

      <DialogFooter>
        <Button variant="ghost" @click="modelOpen = false">取消</Button>
        <Button :disabled="!canSave" @click="save">{{ editing ? '保存修改' : '创建集' }}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import type { PromptGroup } from '~/composables/usePrompts'

/** 新建/编辑提示词集弹窗：轻表单（名/描述/标签），保存动作 emit 给页面接线。 */

const props = defineProps<{
  /** 编辑目标；null = 新建 */
  editing: PromptGroup | null
  existingTags: string[]
}>()

const emit = defineEmits<{
  /** 保存成功（页面负责刷新数据） */
  saved: [group: PromptGroup | null]
}>()

const modelOpen = defineModel<boolean>('open', { default: false })

const emptyForm = () => ({ name: '', description: '', tagsInput: '' })
const form = ref(emptyForm())

/** 挂载即打开（父级 v-if 卸载式控制），立即重置表单。 */
watch(
  () => modelOpen.value,
  (open) => {
    if (!open) return
    form.value = props.editing
      ? { name: props.editing.name, description: props.editing.description, tagsInput: props.editing.tags.join(', ') }
      : emptyForm()
  },
  { immediate: true }
)

const formTags = computed(() =>
  form.value.tagsInput.split(/[,，]/).map((t) => t.trim()).filter(Boolean)
)

const isNewTag = (t: string) => !props.existingTags.some((e) => e.toLowerCase() === t.toLowerCase())

const canSave = computed(() => form.value.name.trim() !== '')

/** 移除表单里的一个标签。 */
function removeFormTag(t: string) {
  form.value.tagsInput = formTags.value.filter((x) => x !== t).join(', ')
}

/** 保存：新建 POST / 编辑 PATCH（成功后 emit 让页面刷新并回开集详情）。 */
async function save() {
  if (!canSave.value) return
  const body = { name: form.value.name.trim(), description: form.value.description.trim(), tags: formTags.value }
  try {
    if (props.editing) {
      const res = await $fetch<{ group: PromptGroup }>(`/api/tools/prompts/groups/${props.editing.id}`, {
        method: 'PATCH',
        body
      })
      toast.success('已保存集信息')
      modelOpen.value = false
      emit('saved', res.group)
    } else {
      const res = await $fetch<{ group: PromptGroup }>('/api/tools/prompts/groups', { method: 'POST', body })
      toast.success(`已创建「${res.group.name}」，可添加阶段提示词`)
      modelOpen.value = false
      emit('saved', res.group)
    }
  } catch (e: unknown) {
    const m = e as { data?: { statusMessage?: string }; message?: string }
    toast.error(m?.data?.statusMessage ?? m?.message ?? '保存失败，请重试')
  }
}
</script>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-top: 2px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.f-label {
  font-size: 12.5px;
  color: var(--n-7);
}
.form-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 2px;
}
.form-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 4px 2px 10px;
  font-size: 12.5px;
  border-radius: 999px;
  border: 1px solid var(--n-3);
  color: var(--n-8);
  background: var(--n-2);
}
.form-chip.new {
  border-color: var(--accent);
}
.new-dot {
  font-size: 10.5px;
  color: var(--accent);
}
.chip-x {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--n-6);
  cursor: pointer;
  font-size: 13px;
  line-height: 1;
}
.chip-x:hover {
  background: var(--n-4);
  color: var(--n-9);
}
</style>
