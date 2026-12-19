# 安全检查清单

- [ ] Supabase Email provider已启用
- [ ] Supabase公开注册已关闭
- [ ] 仅手动创建本人账号
- [ ] 已执行`supabase/schema.sql`
- [ ] 所有业务表均启用RLS
- [ ] 所有策略均限制`owner_id = auth.uid()`
- [ ] 前端只使用anon/publishable key
- [ ] 未将service_role/secret key放入仓库
- [ ] GitHub Pages网址已加入Supabase Redirect URLs
- [ ] 未登录时看不到任何私人记录
- [ ] 退出登录后无法继续读取私人记录
- [ ] 备份文件不包含密钥
