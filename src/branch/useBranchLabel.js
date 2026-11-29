import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { getBranchLabel } from '../lib/branches.js'

// Gives branchLabel(branch): "فرع المحاميد" in the current language, or, for a branch with a
// store name of its own on its sign, "أسواق بيارق التوفيق التجارية - فرع الحرازات"
// (getBranchLabel in src/lib/branches.js).
export function useBranchLabel() {
  const { t, language } = useLanguage()
  return (branch) =>
    getBranchLabel({ branch, store, template: t.contact.branch, language })
}
