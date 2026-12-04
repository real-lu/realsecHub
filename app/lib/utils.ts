import type { ClassValue } from 'clsx'
import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** shadcn-vue 标准的类名合并工具（后者覆盖前者）。 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
