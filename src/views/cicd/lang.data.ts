/** 语言选项，服务基线和流水线模板共用 */
const FRONTEND = [
  'Vue',
  'React',
  'Angular',
  'Svelte',
  'Next.js',
  'Nuxt',
  'TypeScript',
  'JavaScript',
  'HTML',
  '小程序',
  'uni-app',
  'Flutter',
];
const BACKEND = [
  'Java',
  'Go',
  'Python',
  'PHP',
  'Node.js',
  'C#',
  'C++',
  'C',
  'Rust',
  'Kotlin',
  'Scala',
  'Ruby',
  'Shell',
];

const toOptions = (langs: string[]) => langs.map((lang) => ({ label: lang, value: lang }));

export const langOptions = toOptions([...BACKEND, ...FRONTEND]);

export type LangKind = 'frontend' | 'backend';

export const langOptionsByKind: Record<LangKind, typeof langOptions> = {
  frontend: toOptions(FRONTEND),
  backend: toOptions(BACKEND),
};

/** 按语言区分前后端，没有填语言的按 Java 算 */
export const getLangKind = (lang?: string): LangKind =>
  lang === 'Vue/TS' || FRONTEND.includes(lang || '') ? 'frontend' : 'backend';

/** 旧数据的语言是合写的 Vue/TS，选 Vue 或 TypeScript 都能筛选到 */
export const matchLang = (value: string | undefined, lang: string) =>
  value === lang || (value === 'Vue/TS' && ['Vue', 'TypeScript'].includes(lang));
