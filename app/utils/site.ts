/** 站点首次上线日（2026-11-30 部署到服务器）——「已运行 N 天」全站唯一来源 */
export const SITE_LAUNCH_DATE = new Date('2026-11-30')

/** 距上线已运行的天数：向上取整，上线当天记 1 天 */
export function siteRunDays(now = Date.now()): number {
  return Math.max(1, Math.ceil((now - SITE_LAUNCH_DATE.getTime()) / 86400000))
}
