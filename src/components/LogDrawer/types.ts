export interface LogSource {
  /** WebSocket 接口地址，不含公共前缀 */
  path: string;
  params: Record<string, string>;
}

export interface LogDrawerInstance {
  /** 按当前的来源重新连接 */
  connect: () => void;
}
