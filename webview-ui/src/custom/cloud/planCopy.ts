/* Shared plan copy for the new pricing/feature strings. */
import { t } from "../i18n"

export const FREE_FEATURES = [
	t("plan.free.rotation"),
	t("plan.free.agent"),
	t("plan.free.providers"),
	t("plan.free.credits"),
	t("plan.free.pi"),
	t("plan.free.git"),
	t("plan.free.local"),
	t("plan.free.offline"),
	t("plan.free.login"),
]

export const PRO_FEATURES = [
	t("plan.pro.everything"),
	t("plan.pro.auto"),
	t("plan.pro.deep"),
	t("plan.pro.credits"),
	t("plan.pro.sprint"),
	t("plan.pro.addons"),
	t("plan.pro.fallback"),
	t("plan.pro.device"),
]

export const LEGAL_URLS = {
	terms: "https://vdevai.com/terms",
	privacy: "https://vdevai.com/privacy",
	refund: "https://vdevai.com/refund",
	support: "mailto:support@vdevai.com",
}
