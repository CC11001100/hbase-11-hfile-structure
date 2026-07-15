/**
 * HFile 物理结构 — 步骤生成器
 *
 * 动画展示 HBase HFile 的物理布局：Data Block 存 KeyValue（带版本），
 * Bloom Block 与 Data Block 属「Scanned block」组（顺序扫描时读），
 * FileInfo 与 Index 属「Non-scanned block」组；Trailer 固定在文件尾部，
 * 读取时从 Trailer 反向定位 FileInfo 与各 Index，再下钻 Data Block。
 */
import type { Step, VisualElement, VariableState } from '../types'

/** HFile 物理结构伪代码 */
export const TEMPLATE_CODE = `// 读取 HFile：从 Trailer 反向定位
HFileReader reader = new HFileReader(path);   // 打开 HFile
Trailer trailer = reader.getTrailer();        // 1. 尾部 Trailer (固定长度)
FileInfo info = trailer.getFileInfo();        // 2. 文件元数据
HFileBlock index = trailer.getDataIndex();    // 3. 数据索引
DataBlock block = reader.getDataBlock(index); // 4. 下钻到 DataBlock
// HFile 布局：DataBlock... | Bloom | DataIndex | MetaIndex | FileInfo | Trailer`

// 画布布局常量（从左到右模拟文件物理偏移，Trailer 在最右/尾）
const LAYOUT = {
  dataBlocks: { x: 30, y: 90, w: 230, h: 100, label: 'Data Blocks' },
  bloomBlock: { x: 290, y: 90, w: 120, h: 100, label: 'Bloom Block' },
  dataIndex: { x: 440, y: 90, w: 120, h: 100, label: 'Data Index' },
  metaIndex: { x: 590, y: 90, w: 120, h: 100, label: 'Meta Index' },
  fileInfo: { x: 740, y: 90, w: 120, h: 100, label: 'FileInfo' },
  trailer: { x: 890, y: 90, w: 100, h: 100, label: 'Trailer' },
  reader: { x: 30, y: 250, w: 180, h: 70, label: 'HFileReader' },
}

function makeElements(highlight?: string): VisualElement[] {
  const mk = (
    key: keyof typeof LAYOUT,
    type: string,
    state: string,
    sub?: string
  ): VisualElement => {
    const l = LAYOUT[key]
    return {
      id: key,
      type,
      label: l.label,
      subLabel: sub,
      x: l.x,
      y: l.y,
      width: l.w,
      height: l.h,
      state: key === highlight ? 'active' : state,
    }
  }
  return [
    mk('dataBlocks', 'block', 'idle', 'KeyValue x1024'),
    mk('bloomBlock', 'block', 'idle', 'bit map'),
    mk('dataIndex', 'block', 'idle', 'index'),
    mk('metaIndex', 'block', 'idle', 'meta'),
    mk('fileInfo', 'block', 'idle', 'meta data'),
    mk('trailer', 'block', 'idle', 'fixed len'),
    mk('reader', 'rs', 'idle'),
  ]
}

export function generateSteps(): Step[] {
  const steps: Step[] = []
  let idx = 0

  const push = (
    desc: string,
    line: number,
    vars: VariableState[],
    elements: VisualElement[],
    arrows: { from: string; to: string; label?: string }[] = [],
    actionLabel?: string,
    statusText?: string
  ) => {
    steps.push({
      index: idx++,
      description: desc,
      currentLine: line,
      variables: vars,
      elements,
      connections: arrows.map((a, i) => ({
        id: `arrow-${i}`,
        fromId: a.from,
        toId: a.to,
        kind: 'arrow' as const,
        label: a.label,
      })),
      annotations: [],
      actionLabel,
      statusText: statusText ?? desc,
    })
  }

  // 步骤 0：HFile 物理布局总览
  push(
    'HFile 物理布局：DataBlock... | Bloom | DataIndex | MetaIndex | FileInfo | Trailer，Trailer 在尾部',
    0,
    [
      { name: 'blockSize', value: '64KB', line: 1, type: 'int' },
      { name: 'dataBlocks', value: '1024', line: 7, type: 'int' },
      { name: 'trailerOffset', value: 'EOF', line: 7, type: 'long' },
    ],
    makeElements(),
    [
      { from: 'dataBlocks', to: 'bloomBlock', label: '顺序' },
      { from: 'fileInfo', to: 'trailer', label: '尾部' },
    ],
    'OVERVIEW',
    'HFile 总览'
  )

  // 步骤 1：Data Block 存 KeyValue
  push(
    'Data Block（默认 64KB）存放 KeyValue：每个 Cell 含 row/cf/cq/ts/type/value，按序排列',
    1,
    [
      { name: 'blockSize', value: '64KB', line: 1, type: 'int' },
      { name: 'dataBlocks', value: '1024', line: 7, type: 'int' },
    ],
    makeElements('dataBlocks'),
    [],
    'DATA',
    'Data Block'
  )

  // 步骤 2：Bloom Block（Scanned block 组）
  push(
    'Bloom Block 与 Data Block 属 Scanned block 组：顺序扫描时一并读取，加速点查过滤',
    7,
    [
      { name: 'scannedBlocks', value: 'Data,Bloom', line: 7, type: 'group' },
    ],
    makeElements('bloomBlock'),
    [{ from: 'dataBlocks', to: 'bloomBlock', label: '同组' }],
    'BLOOM',
    'Bloom Block'
  )

  // 步骤 3：DataIndex / MetaIndex / FileInfo（Non-scanned 组）
  push(
    'DataIndex / MetaIndex / FileInfo 属 Non-scanned block 组：仅按需读取，不全扫描',
    7,
    [
      { name: 'nonScanned', value: 'Index,FileInfo', line: 7, type: 'group' },
      { name: 'fileInfo', value: 'KV meta', line: 3, type: 'FileInfo' },
    ],
    makeElements('dataIndex'),
    [{ from: 'dataIndex', to: 'metaIndex', label: '同组' }],
    'INDEX',
    'Index / FileInfo'
  )

  // 步骤 4：Trailer 在尾部
  push(
    'Trailer 固定长度、位于文件尾部（trailerOffset=EOF），记录各 Block 偏移与版本',
    7,
    [
      { name: 'trailer', value: 'fixed len', line: 7, type: 'Trailer' },
      { name: 'trailerOffset', value: 'EOF', line: 7, type: 'long' },
    ],
    makeElements('trailer'),
    [{ from: 'fileInfo', to: 'trailer', label: '尾部' }],
    'TRAILER',
    'Trailer (尾)'
  )

  // 步骤 5：读取从 Trailer 反向定位
  push(
    '打开 HFile：先读尾部 Trailer，从中拿到 FileInfo 与各 Index 的偏移',
    3,
    [
      { name: 'reader', value: 'HFileReader', line: 1, type: 'HFileReader' },
      { name: 'trailer', value: 'getTrailer()', line: 2, type: 'Trailer' },
    ],
    makeElements('reader'),
    [{ from: 'reader', to: 'trailer', label: '1.读Trailer' }],
    'OPEN',
    '读 Trailer'
  )

  // 步骤 6：从 Trailer 取 FileInfo
  push(
    '从 Trailer 取 FileInfo（文件元数据： comparator、最大 rowKey 等）',
    3,
    [
      { name: 'fileInfo', value: 'getFileInfo()', line: 3, type: 'FileInfo' },
    ],
    makeElements('fileInfo'),
    [{ from: 'trailer', to: 'fileInfo', label: '2.getFileInfo' }],
    'META',
    '取 FileInfo'
  )

  // 步骤 7：取 DataIndex 下钻到 DataBlock
  push(
    '从 Trailer 取 DataIndex，二分定位目标 Data Block，再下钻读取实际 KeyValue',
    5,
    [
      { name: 'dataIndex', value: 'getDataIndex()', line: 4, type: 'HFileBlock' },
      { name: 'block', value: 'getDataBlock()', line: 5, type: 'DataBlock' },
    ],
    makeElements('dataIndex'),
    [
      { from: 'trailer', to: 'dataIndex', label: '3.getIndex' },
      { from: 'dataIndex', to: 'dataBlocks', label: '4.下钻Block' },
    ],
    'SEEK',
    '下钻 DataBlock'
  )

  // 步骤 8：命中完成
  push(
    '定位到 Data Block 内的目标 KeyValue，HFile 反向定位读取完成',
    5,
    [
      { name: 'result', value: 'KeyValue hit', line: 5, type: 'DataBlock' },
    ],
    makeElements('dataBlocks').map((e) => ({
      ...e,
      state: e.id === 'dataBlocks' ? 'done' : e.state,
    })),
    [{ from: 'dataIndex', to: 'dataBlocks', label: '命中' }],
    'DONE',
    '读取完成'
  )

  return steps
}
