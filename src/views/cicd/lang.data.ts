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

export const langOptions = [...BACKEND, ...FRONTEND].map((lang) => ({ label: lang, value: lang }));

/** 只分两种颜色：前端绿色（包括拆分前合写的 Vue/TS），后端蓝色；不认识的用默认灰色 */
export function getLangColor(lang: string) {
  if (lang === 'Vue/TS' || FRONTEND.includes(lang)) return 'green';
  return BACKEND.includes(lang) ? 'blue' : 'default';
}

/** 旧数据的语言是合写的 Vue/TS，选 Vue 或 TypeScript 都能筛选到 */
export const matchLang = (value: string | undefined, lang: string) =>
  value === lang || (value === 'Vue/TS' && ['Vue', 'TypeScript'].includes(lang));
