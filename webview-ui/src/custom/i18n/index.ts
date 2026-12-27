/* Lightweight i18n for new VdevAI pricing and legal strings. Existing screens stay English. */
const en = {
	"plan.free.rotation": "Automatic multi-key rotation with configurable retry failover (1-3 attempts)",
	"plan.free.agent": "Full autonomous AI coding agent: plan, code, test, debug, CI/CD, deploy, MCP tools",
	"plan.free.providers": "40+ AI providers plus Ollama, LM Studio, Copilot, Claude Code and ChatGPT",
	"plan.free.credits": "10 one-time VdevAI Credits (GitHub 30+ days old instant, or email signup - AI-AUTO)",
	"plan.free.login": "No login or credit card",

	"plan.pro.auto": "Hosted AI-AUTO routing picks a better model automatically",
	"plan.pro.deep": "DEEP reasoning and premium AI models of your choice",
	"plan.pro.credits": "1,000 VdevAI Credits / month",
	"plan.pro.sprint": "5-hour sprint shown as a 0-100% usage meter",
	"plan.pro.addons": "Non-expiring VdevAI Credits add-ons (no sprint caps)",
	"plan.pro.fallback": "Automatic fallback to BYOK or local models on credits outage",
	"legal.terms": "Terms of Service",
	"legal.privacy": "Privacy Policy",
	"legal.refund": "Refund Policy",
	"legal.support": "Contact support",
}
export type MessageKey =
	| keyof typeof en
	| "plan.free.pi"
	| "plan.free.git"
	| "plan.free.local"
	| "plan.free.offline"
	| "plan.pro.everything"
	| "plan.pro.device"
type Dictionary = { [key: string]: string }
const de: Dictionary = {
	"plan.free.rotation": "Automatische Multi-Key-Rotation mit konfigurierbarem Retry-Failover (1-3 Versuche)",
	"plan.free.agent": "Vollautonomer KI-Coding-Agent: Planen, Coden, Testen, Debuggen, CI/CD, Deploy, MCP-Tools",
	"plan.free.providers": "40+ KI-Anbieter plus Ollama, LM Studio, Copilot, Claude Code und ChatGPT",
	"plan.free.credits": "10 einmalige VdevAI Credits (GitHub-Anmeldung - AI-AUTO)",
	"plan.free.login": "Kein Login oder Kreditkarte",
	"plan.pro.auto": "Hosted AI-AUTO waehlt automatisch ein besseres Modell",
	"plan.pro.deep": "DEEP-Reasoning und Premium-KI-Modelle nach Wahl",
	"plan.pro.credits": "1.000 VdevAI Credits / Monat",
	"plan.pro.sprint": "5-Stunden-Sprint als 0-100%-Verbrauchsanzeige",
	"plan.pro.addons": "Nicht ablaufende VdevAI Credits Add-ons (keine Sprint-Limits)",
	"plan.pro.fallback": "Automatischer Fallback auf BYOK oder lokale Modelle bei Credit-Ausfall",
	"legal.terms": "Nutzungsbedingungen",
	"legal.privacy": "Datenschutzerklaerung",
	"legal.refund": "Rueckerstattungsrichtlinie",
	"legal.support": "Support kontaktieren",
}
const es: Dictionary = {
	"plan.free.rotation": "Rotacion automatica de varias claves con reintentos configurables (1-3 intentos)",
	"plan.free.agent":
		"Agente de codigo autonomo completo: planificar, programar, probar, depurar, CI/CD, desplegar, herramientas MCP",
	"plan.free.providers": "Mas de 40 proveedores de IA, ademas de Ollama, LM Studio, Copilot, Claude Code y ChatGPT",
	"plan.free.credits": "10 creditos VdevAI unicos (inicio de sesion con GitHub - AI-AUTO)",
	"plan.free.login": "Sin inicio de sesion ni tarjeta de credito",
	"plan.pro.auto": "El enrutamiento AI-AUTO alojado elige automaticamente un mejor modelo",
	"plan.pro.deep": "Razonamiento DEEP y modelos de IA premium a tu eleccion",
	"plan.pro.credits": "1.000 creditos VdevAI / mes",
	"plan.pro.sprint": "Sprint de 5 horas mostrado como medidor de uso de 0-100%",
	"plan.pro.addons": "Complementos de creditos VdevAI sin caducidad (sin limites de sprint)",
	"plan.pro.fallback": "Respaldo automatico a BYOK o modelos locales si se agotan los creditos",
	"legal.terms": "Terminos del servicio",
	"legal.privacy": "Politica de privacidad",
	"legal.refund": "Politica de reembolsos",
	"legal.support": "Contactar con soporte",
}
const ja: Dictionary = {
	"plan.free.rotation": "設定可能なリトライフェイルオーバー付き自動マルチキーローテーション（1〜3回）",
	"plan.free.agent": "完全自律型AIコーディングエージェント：計画、実装、テスト、デバッグ、CI/CD、デプロイ、MCPツール",
	"plan.free.providers": "40以上のAIプロバイダーに加え、Ollama、LM Studio、Copilot、Claude Code、ChatGPTに対応",
	"plan.free.credits": "10回限りのVdevAIクレジット（GitHubサインイン - AI-AUTO）",
	"plan.free.login": "ログインもクレジットカードも不要",
	"plan.pro.auto": "ホスト型AI-AUTOがより良いモデルを自動選択",
	"plan.pro.deep": "DEEP推論と選べるプレミアムAIモデル",
	"plan.pro.credits": "月1,000 VdevAIクレジット",
	"plan.pro.sprint": "5時間スプリントを0〜100%の使用量メーターで表示",
	"plan.pro.addons": "期限のないVdevAIクレジット追加パック（スプリント上限なし）",
	"plan.pro.fallback": "クレジット切れ時はBYOKまたはローカルモデルへ自動フォールバック",
	"legal.terms": "利用規約",
	"legal.privacy": "プライバシーポリシー",
	"legal.refund": "返金ポリシー",
	"legal.support": "サポートに問い合わせる",
}
const ko: Dictionary = {
	"plan.free.rotation": "구성 가능한 재시도 페일오버(1-3회)가 포함된 자동 멀티 키 로테이션",
	"plan.free.agent": "완전 자율 AI 코딩 에이전트: 계획, 코딩, 테스트, 디버그, CI/CD, 배포, MCP 도구",
	"plan.free.providers": "40개 이상의 AI 제공자와 Ollama, LM Studio, Copilot, Claude Code, ChatGPT 지원",
	"plan.free.credits": "1회성 VdevAI 크레딧 10개(GitHub 로그인 - AI-AUTO)",
	"plan.free.login": "로그인이나 신용카드 불필요",
	"plan.pro.auto": "호스팅 AI-AUTO가 더 나은 모델을 자동으로 선택",
	"plan.pro.deep": "DEEP 추론과 선택 가능한 프리미엄 AI 모델",
	"plan.pro.credits": "월 1,000 VdevAI 크레딧",
	"plan.pro.sprint": "5시간 스프린트를 0-100% 사용량 미터로 표시",
	"plan.pro.addons": "만료되지 않는 VdevAI 크레딧 추가 구매(스프린트 제한 없음)",
	"plan.pro.fallback": "크레딧 소진 시 BYOK 또는 로컬 모델로 자동 폴백",
	"legal.terms": "서비스 약관",
	"legal.privacy": "개인정보 처리방침",
	"legal.refund": "환불 정책",
	"legal.support": "지원 문의",
}
const ptBR: Dictionary = {
	"plan.free.rotation": "Rotacao automatica de varias chaves com nova tentativa configuravel (1-3 tentativas)",
	"plan.free.agent":
		"Agente de codigo autonomo completo: planejar, codificar, testar, depurar, CI/CD, implantar, ferramentas MCP",
	"plan.free.providers": "Mais de 40 provedores de IA, alem de Ollama, LM Studio, Copilot, Claude Code e ChatGPT",
	"plan.free.credits": "10 creditos VdevAI unicos (login com GitHub - AI-AUTO)",
	"plan.free.login": "Sem login ou cartao de credito",
	"plan.pro.auto": "O roteamento AI-AUTO hospedado escolhe automaticamente um modelo melhor",
	"plan.pro.deep": "Raciocinio DEEP e modelos de IA premium a sua escolha",
	"plan.pro.credits": "1.000 creditos VdevAI / mes",
	"plan.pro.sprint": "Sprint de 5 horas exibido como medidor de uso de 0-100%",
	"plan.pro.addons": "Pacotes de creditos VdevAI sem expiracao (sem limites de sprint)",
	"plan.pro.fallback": "Fallback automatico para BYOK ou modelos locais quando os creditos acabam",
	"legal.terms": "Termos de Servico",
	"legal.privacy": "Politica de Privacidade",
	"legal.refund": "Politica de Reembolso",
	"legal.support": "Contatar suporte",
}
const zhCN: Dictionary = {
	"plan.free.rotation": "自动多密钥轮换，可配置重试故障转移（1-3 次）",
	"plan.free.agent": "完整自主 AI 编码代理：规划、编码、测试、调试、CI/CD、部署、MCP 工具",
	"plan.free.providers": "40+ AI 提供商，以及 Ollama、LM Studio、Copilot、Claude Code 和 ChatGPT",
	"plan.free.credits": "10 个一次性 VdevAI 积分（GitHub 登录 - AI-AUTO）",
	"plan.free.login": "无需登录或信用卡",
	"plan.pro.auto": "托管 AI-AUTO 自动选择更合适的模型",
	"plan.pro.deep": "DEEP 推理和可选的优质 AI 模型",
	"plan.pro.credits": "每月 1,000 VdevAI 积分",
	"plan.pro.sprint": "5 小时冲刺以 0-100% 使用量仪表显示",
	"plan.pro.addons": "永不过期的 VdevAI 积分附加包（无冲刺上限）",
	"plan.pro.fallback": "积分用尽时自动回退到 BYOK 或本地模型",
	"legal.terms": "服务条款",
	"legal.privacy": "隐私政策",
	"legal.refund": "退款政策",
	"legal.support": "联系支持",
}
const zhTW: Dictionary = {
	"plan.free.rotation": "自動多金鑰輪換，可設定重試容錯移轉（1-3 次）",
	"plan.free.agent": "完整自主 AI 編碼代理：規劃、編碼、測試、除錯、CI/CD、部署、MCP 工具",
	"plan.free.providers": "40+ AI 供應商，以及 Ollama、LM Studio、Copilot、Claude Code 和 ChatGPT",
	"plan.free.credits": "10 個一次性 VdevAI 點數（GitHub 登入 - AI-AUTO）",
	"plan.free.login": "無需登入或信用卡",
	"plan.pro.auto": "託管 AI-AUTO 自動選擇更合適的模型",
	"plan.pro.deep": "DEEP 推理和可選的優質 AI 模型",
	"plan.pro.credits": "每月 1,000 VdevAI 點數",
	"plan.pro.sprint": "5 小時衝刺以 0-100% 使用量儀表顯示",
	"plan.pro.addons": "永不過期的 VdevAI 點數附加包（無衝刺上限）",
	"plan.pro.fallback": "點數用盡時自動回退到 BYOK 或本機模型",
	"legal.terms": "服務條款",
	"legal.privacy": "隱私權政策",
	"legal.refund": "退款政策",
	"legal.support": "聯絡支援",
}
const arSA: Dictionary = {
	"plan.free.rotation": "تدوير تلقائي لمفاتيح متعددة مع إعادة محاولة قابلة للضبط (1-3 محاولات)",
	"plan.free.agent": "وكيل برمجة ذكي مستقل بالكامل: تخطيط، برمجة، اختبار، تصحيح، CI/CD، نشر، أدوات MCP",
	"plan.free.providers": "أكثر من 40 مزود ذكاء اصطناعي بالإضافة إلى Ollama وLM Studio وCopilot وClaude Code وChatGPT",
	"plan.free.credits": "10 أرصدة VdevAI لمرة واحدة (تسجيل الدخول عبر GitHub - AI-AUTO)",
	"plan.free.login": "بدون تسجيل دخول أو بطاقة ائتمان",
	"plan.pro.auto": "توجيه AI-AUTO المستضاف يختار نموذجًا أفضل تلقائيًا",
	"plan.pro.deep": "استدلال DEEP ونماذج ذكاء اصطناعي متميزة حسب اختيارك",
	"plan.pro.credits": "1,000 رصيد VdevAI شهريًا",
	"plan.pro.sprint": "سباق 5 ساعات يظهر كمقياس استخدام 0-100%",
	"plan.pro.addons": "حزم أرصدة VdevAI غير منتهية الصلاحية (بدون حدود للسباق)",
	"plan.pro.fallback": "رجوع تلقائي إلى BYOK أو النماذج المحلية عند نفاد الأرصدة",
	"legal.terms": "شروط الخدمة",
	"legal.privacy": "سياسة الخصوصية",
	"legal.refund": "سياسة الاسترداد",
	"legal.support": "اتصل بالدعم",
}
const dictionaries: { [locale: string]: Dictionary } = {
	en,
	de,
	es,
	ja,
	ko,
	"pt-BR": ptBR,
	"zh-cn": zhCN,
	"zh-tw": zhTW,
	"ar-sa": arSA,
}
export const SUPPORTED_LOCALES = Object.keys(dictionaries)
export function resolveLocale(input?: string): string {
	const raw = (input || (typeof navigator === "undefined" ? "en" : navigator.language) || "en").toLowerCase()
	if (raw.startsWith("pt")) return "pt-BR"
	if (raw.startsWith("zh")) return raw.includes("tw") || raw.includes("hk") ? "zh-tw" : "zh-cn"
	if (raw.startsWith("ar")) return "ar-sa"
	if (raw.startsWith("de")) return "de"
	if (raw.startsWith("es")) return "es"
	if (raw.startsWith("ja")) return "ja"
	if (raw.startsWith("ko")) return "ko"
	return "en"
}
export function t(key: MessageKey, vars?: { [name: string]: string | number }, locale?: string): string {
	const localeKey = resolveLocale(locale)
	const dictionary = { ...(dictionaries[localeKey] ?? en), ...(extra[localeKey] ?? {}) }
	let value = dictionary[key] ?? (en as Dictionary)[key] ?? key
	if (vars) {
		for (const [name, replacement] of Object.entries(vars)) {
			value = value.replace(new RegExp("\\{" + name + "\\}", "g"), String(replacement))
		}
	}
	return value
}
export function dirFor(locale?: string): "ltr" | "rtl" {
	return resolveLocale(locale) === "ar-sa" ? "rtl" : "ltr"
}
export const messages = dictionaries

const extra: { [locale: string]: Dictionary } = {
	en: {
		"plan.free.pi": "Project Intelligence included",
		"plan.free.git": "Git, PR management and GitHub Actions workflows",
		"plan.free.local": "Support for locally hosted models",
		"plan.free.offline": "100% local and offline models via Ollama and LM Studio",
		"plan.pro.everything": "Everything in Free, plus:",
		"plan.pro.device": "Pro plan active on 1 device simultaneously",
	},
	de: {
		"plan.free.pi": "Projekt Intelligence enthalten",
		"plan.free.git": "Git-, PR- und GitHub-Actions-Workflows",
		"plan.free.local": "Unterstuetzung lokal gehosteter Modelle",
		"plan.free.offline": "100% lokale und Offline-Modelle ueber Ollama und LM Studio",
		"plan.pro.everything": "Alles aus Free, plus:",
		"plan.pro.device": "Pro-Plan gleichzeitig auf 1 Geraet aktiv",
	},
	es: {
		"plan.free.pi": "Project Intelligence incluido",
		"plan.free.git": "Flujos de Git, PR y GitHub Actions",
		"plan.free.local": "Soporte para modelos alojados localmente",
		"plan.free.offline": "Modelos 100% locales y sin conexion con Ollama y LM Studio",
		"plan.pro.everything": "Todo lo de Free, y ademas:",
		"plan.pro.device": "Plan Pro activo en 1 dispositivo a la vez",
	},
	ja: {
		"plan.free.pi": "Project Intelligence を含む",
		"plan.free.git": "Git、PR、GitHub Actions ワークフロー",
		"plan.free.local": "ローカルホスト型モデルをサポート",
		"plan.free.offline": "Ollama と LM Studio による100%ローカル・オフラインモデル",
		"plan.pro.everything": "Free のすべてに加えて:",
		"plan.pro.device": "Pro プランは同時に1台のデバイスで有効",
	},
	ko: {
		"plan.free.pi": "Project Intelligence 포함",
		"plan.free.git": "Git, PR 및 GitHub Actions 워크플로",
		"plan.free.local": "로컬 호스팅 모델 지원",
		"plan.free.offline": "Ollama 및 LM Studio를 통한 100% 로컬·오프라인 모델",
		"plan.pro.everything": "Free의 모든 기능에 더해:",
		"plan.pro.device": "Pro 플랜은 동시에 1개 기기에서 활성",
	},
	"pt-BR": {
		"plan.free.pi": "Project Intelligence incluido",
		"plan.free.git": "Fluxos de Git, PR e GitHub Actions",
		"plan.free.local": "Suporte a modelos hospedados localmente",
		"plan.free.offline": "Modelos 100% locais e offline via Ollama e LM Studio",
		"plan.pro.everything": "Tudo do Free, mais:",
		"plan.pro.device": "Plano Pro ativo em 1 dispositivo por vez",
	},
	"zh-cn": {
		"plan.free.pi": "包含 Project Intelligence",
		"plan.free.git": "Git、PR 和 GitHub Actions 工作流",
		"plan.free.local": "支持本地托管模型",
		"plan.free.offline": "通过 Ollama 和 LM Studio 实现 100% 本地与离线模型",
		"plan.pro.everything": "包含 Free 全部功能，另加：",
		"plan.pro.device": "Pro 计划同时可在 1 台设备上使用",
	},
	"zh-tw": {
		"plan.free.pi": "包含 Project Intelligence",
		"plan.free.git": "Git、PR 和 GitHub Actions 工作流程",
		"plan.free.local": "支援本機託管模型",
		"plan.free.offline": "透過 Ollama 和 LM Studio 實現 100% 本機與離線模型",
		"plan.pro.everything": "包含 Free 全部功能，另加：",
		"plan.pro.device": "Pro 方案同時可在 1 台裝置上使用",
	},
	"ar-sa": {
		"plan.free.pi": "يتضمن Project Intelligence",
		"plan.free.git": "سير عمل Git وPR وGitHub Actions",
		"plan.free.local": "دعم النماذج المستضافة محليًا",
		"plan.free.offline": "نماذج محلية وغير متصلة 100% عبر Ollama وLM Studio",
		"plan.pro.everything": "كل ما في Free، بالإضافة إلى:",
		"plan.pro.device": "خطة Pro نشطة على جهاز واحد في الوقت نفسه",
	},
}
