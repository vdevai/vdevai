import { describe, expect, it } from "vitest"
import { messages, resolveLocale, t } from "../index"

describe("VdevAI i18n", () => {
	it("has every English key in every supported locale", () => {
		const keys = Object.keys(messages.en)
		for (const locale of Object.keys(messages)) {
			for (const key of keys) {
				expect(messages[locale][key], `${locale} is missing ${key}`).toBeTruthy()
			}
		}
	})

	it("resolves regional and legacy locale codes", () => {
		expect(resolveLocale("de-DE")).toBe("de")
		expect(resolveLocale("pt-BR")).toBe("pt-BR")
		expect(resolveLocale("zh-Hant-TW")).toBe("zh-tw")
		expect(resolveLocale("ar-SA")).toBe("ar-sa")
		expect(resolveLocale("fr-FR")).toBe("en")
	})

	it("returns translated plan and legal strings", () => {
		expect(t("plan.pro.credits", undefined, "de")).toContain("1.000")
		expect(t("legal.refund", undefined, "ja")).toBe("返金ポリシー")
		expect(t("legal.terms", undefined, "ar-sa")).toBe("شروط الخدمة")
		expect(t("plan.free.pi", undefined, "de")).toBe("Projekt Intelligence enthalten")
	})
})
