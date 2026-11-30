import { createPrivateKey, randomBytes, sign } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const privateKeyPath = resolve(__dirname, '.private-key.pem')

if (!existsSync(privateKeyPath)) {
  console.error('未找到私钥，请先运行: pnpm gen:keys')
  process.exit(1)
}

function getArg(name, fallback) {
  const prefix = `--${name}=`
  const found = process.argv.find((arg) => arg.startsWith(prefix))
  return found ? found.slice(prefix.length) : fallback
}

const tier = getArg('tier', 'personal')
if (tier !== 'personal' && tier !== 'pro') {
  console.error('无效的 tier，仅支持 personal 或 pro')
  process.exit(1)
}

const count = Number.parseInt(getArg('count', '20'), 10)
if (!Number.isFinite(count) || count < 1 || count > 1000) {
  console.error('count 需为 1 到 1000 之间的整数')
  process.exit(1)
}

const privateKey = createPrivateKey(readFileSync(privateKeyPath, 'utf8'))
const issuedAt = new Date().toISOString().slice(0, 10)
const codes = []

for (let i = 0; i < count; i += 1) {
  const payload = {
    v: 1,
    tier,
    id: randomBytes(4).toString('hex').toUpperCase(),
    iat: issuedAt,
  }
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const signature = sign('sha256', Buffer.from(payloadB64, 'utf8'), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  }).toString('base64url')

  codes.push(`IBOX.${payloadB64}.${signature}`)
}

const outputPath = resolve(__dirname, `generated-licenses-${tier}-${issuedAt}.txt`)
writeFileSync(outputPath, `${codes.join('\n')}\n`, 'utf8')

console.log(`已生成 ${count} 个 [${tier}] 激活码，保存到: ${outputPath}`)
console.log('示例激活码（前 3 个）:')
for (const code of codes.slice(0, 3)) {
  console.log(`  ${code}`)
}
