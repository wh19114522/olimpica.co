# 把图片 / 视频放进 Cloudflare 存储桶（R2）——操作手册

本仓库的多媒体访问链路已经是：

```
浏览器 → /api/img?src=…（本项目 Pages Function）
            ├─ 1. 边缘缓存（Cache API，30 天）
            ├─ 2. R2 桶 MEDIA（有了就直出，不再回源）
            └─ 3. 品牌 CDN（仅第一次，取回后立刻写入 R2）
```

所以 **加桶不影响排版、不改任何图片 URL**：前端仍然请求 `/api/img?src=…`，
图片字节、尺寸参数、像素完全一致。配好桶之后，品牌 CDN 只会被访问一次/张。

---

## 1. 桶（已建好）

本项目的桶：**`co-olimpica`**，账户 ID `a0cda7fea203d85fa222e4bbe2f9f7f4`，
S3 端点 `https://a0cda7fea203d85fa222e4bbe2f9f7f4.r2.cloudflarestorage.com`。

```bash
npx wrangler r2 bucket list          # 确认存在
npx wrangler r2 bucket create <otro> # 如需再建
```

> 桶保持**私有**（默认）。不要开 Public access——公开之后任何人可枚举对象。

## 2. 把桶绑到 Pages 项目

二选一：

**A. Dashboard（不用改仓库）**
Pages → 你的项目 `olimpica-co` → Settings → Functions → **R2 bucket bindings** → Add：
Variable name = `MEDIA`，Bucket = **`co-olimpica`** → Save → **重新部署一次**。

**B. `wrangler.toml`（可选）**

仓库里只有 `wrangler.toml.example`：复制成 `wrangler.toml` 后再改 `name` 为真实项目名。

```toml
name = "olimpica-co"          # 必须与 Pages 项目名完全一致，否则自动部署会失败
pages_build_output_dir = "dist"
[[r2_buckets]]
binding = "MEDIA"
bucket_name = "co-olimpica"
```

用 Dashboard（A）最稳妥；用 B 的话请先核对项目名。

绑定生效后自检：

```bash
curl -sI "https://olimpica-co.pages.dev/api/img?src=$(python -c "import urllib.parse;print(urllib.parse.quote('https://olimpica.vteximg.com.br/arquivos/ids/711070/24015332.jpg?v=637741079164700000'))")" | grep -i x-media-source
# 第一次: x-media-source: upstream+saved     （已写入 R2）
# 第二次: x-media-source: r2                 （不再回源）
```

## 3. 批量灌数据（把已有图片搬进桶）

三选一，按机型/网速挑：

**① 直灌桶（推荐，不占磁盘、不需要先下载到本地）**

```powershell
$env:R2_ACCESS_KEY_ID="<Access Key ID>"
$env:R2_SECRET_ACCESS_KEY="<Secret Access Key>"
npm run media:seed -- --probe                 # 只验证凭据/权限（秒级）
npm run media:seed -- --limit 20              # 试 20 个变体
npm run media:seed                            # 全量（默认 420/220/160 ≈ 42.9 万对象）
npm run media:seed -- --widths all            # 加 900 与购物车 168/96/124（≈128.7 万）
npm run media:seed -- --check                 # 只统计还缺多少（不上传）
npm run media:seed -- --list 10               # 列出已上传的对象（S3 ListObjectsV2）
npm run media:seed -- --dry-run               # 只算数量
```

按产品逐张取原图 → `media/<sha256(URL)>.<ext>`；已存在的对象自动跳过，
进度写 `_inspect/media-seed-done.txt`，中断可续跑。

**①-b 通过站点预热（没有 token 时用；需要先绑定 MEDIA）**

```bash
npm run media:sync -- --base https://olimpica-co.pages.dev --concurrency 16
```

- 逐条请求 `/api/img`，Worker 负责回源 + 写 R2 + 写边缘缓存；
- 进度写在 `_inspect/media-done.txt`，中断后重跑自动跳过；
- 想先试水：`--limit 200`。

**② 本地镜像 + rclone（大批量最稳，R2 只接收 PUT）**

```bash
npm run media:mirror -- --mirror ./media --concurrency 24
```

然后在 Cloudflare 控制台建 **R2 API Token**（Object Read & Write，仅限该桶），rclone 配置：

```bash
rclone config create r2 s3 provider=Cloudflare \
  access_key_id=<ACCESS_KEY> secret_access_key=<SECRET_KEY> \
  endpoint=https://a0cda7fea203d85fa222e4bbe2f9f7f4.r2.cloudflarestorage.com region=auto
rclone copy ./media r2:co-olimpica/media --transfers 32 --checkers 32 --fast-list
rclone size r2:co-olimpica
```

**②-b 直接 S3 上传（本仓库自带，无需 rclone / wrangler）**

在 Dashboard → R2 → Manage R2 API Tokens 建一个 **Object Read & Write**、仅限 `co-olimpica` 的令牌，然后：

```powershell
$env:R2_ACCESS_KEY_ID="<Access Key ID>"
$env:R2_SECRET_ACCESS_KEY="<Secret Access Key>"
npm run media:upload -- --check        # 先看缺多少（HEAD 探测，不上传）
npm run media:upload -- --concurrency 16
```
```

> 文件名就是 `sha256(完整URL).扩展名`，和 Worker 里的 key 规则一致；
> Worker 会按 `<hash>.<ext>` 依次找 jpg/png/webp/gif/avif/svg，命中即返回。

**③ 单个文件（调试用）**

```bash
npx wrangler r2 object put co-olimpica/media/<hash>.jpg --file=./media/<hash>.jpg
```

## 4. 验证

```bash
# 页面不再请求品牌 CDN（浏览器 Network 里应只剩本站 + /api/img）
curl -sI "https://olimpica-co.pages.dev/api/img?src=…" | grep -Ei 'x-media-source|cache-control|content-type'
npx wrangler r2 object list co-olimpica --prefix media/ | head
```

前端侧（关键指标）：`document.querySelectorAll('img').filter(i=>!i.naturalWidth).length === 0`。

## 5. 视频

同一桶，key 规则不变（`media/<hash>.<ext>`），只是上传时带正确 `Content-Type`
（`video/mp4`、`video/webm`）。`/api/img` 会原样透传 `content-type`，
`<video src="/api/img?src=…">` 即可播放；如需拖动进度条，建议改用
`<video>` 直连 **自定义域**（见 §7）以支持 Range 请求。

## 6. 费用与容量（按当前目录估算）

| 项 | 估算 |
|---|---|
| 商品图 | 46,303 个商品 · 142,993 张原图 · 每张 6 档尺寸变体 |
| 变体对象数 | 约 17 万 ~ 45 万（取决于实际被访问的尺寸） |
| 平均体积 | 30–60 KB/变体（原图 80–200 KB） |
| 存储 | 约 **6–20 GB** → R2 $0.015/GB·月 ≈ **$0.1–0.3/月** |
| 出流量 | **$0**（R2 到 Internet 免费） |
| Class A/B 操作 | 预热一次性写 ≈ 数十万次，之后只有读/命中缓存 |

## 7. 可选：给桶配公开自定义域（想要直连/CDN 加速时）

R2 桶 → Settings → **Public access → Custom domain** → `media.你的域名`
（域名需在同一 Cloudflare 账户）。之后可：

```html
<img src="https://media.你的域名/media/<hash>.jpg">
```

此时要同步改两处（否则浏览器被 CSP 拦掉）：

- `public/_headers`：`img-src 'self' data: https://media.你的域名;`（视频再加 `media-src`）
- `functions/_shared/headers.js` 同名字段

**本仓库默认不需要这一步**：`/api/img` 已经由 Pages 自己的 CDN 分发，桶保持私有即可。

## 8. 注意

- 桶私有 + `/api/img` 白名单（`olimpica.*`、`mercadolibre`、`colgate`、`hp`）＝ 不会变成公开图床。
- 不要把 R2 的 S3 密钥写进仓库；只放 Cloudflare 环境变量/Secret。
- `_inspect/media-done.txt` 与 `media/` 已加入 `.gitignore`。
- 清空重来：`npx wrangler r2 bucket delete co-olimpica`（注意会断掉已缓存对象的持久层，边缘缓存仍会临时兜底）。
