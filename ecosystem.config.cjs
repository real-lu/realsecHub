/**
 * 本地常驻配置（pm2）：服务脱离终端、崩溃自动拉起。
 * 用法：pm2 start ecosystem.config.cjs ｜ 改完代码 pm2 restart hub-local ｜ 看日志 pm2 logs hub-local
 */
module.exports = {
  apps: [
    {
      name: 'hub-local',
      cwd: __dirname,
      script: '.output/server/index.mjs',
      node_args: '--env-file=.env',
      // 只听本机回环：本地站点不暴露到局域网（浏览器用 localhost:3001 访问不受影响）
      env: { PORT: 3001, NITRO_HOST: '127.0.0.1' },
      // shell 里若残留 OSS_* 会盖过 .env（--env-file 不覆盖已有变量），一律过滤掉
      filter_env: ['OSS_ACCESS_KEY_ID', 'OSS_ACCESS_KEY_SECRET'],
      out_file: '.data/pm2/out.log',
      error_file: '.data/pm2/error.log',
      time: true,
    },
  ],
}
