import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PredictionWorkbench from './PredictionWorkbench.vue'
import ImageStage from './ImageStage.vue'
import { PredictError, predictImage } from '../lib/api'
import type { PredictionResult } from '../lib/types'

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api')>()
  return { ...actual, predictImage: vi.fn(), fetchHealth: vi.fn() }
})

const mockedPredict = vi.mocked(predictImage)

const RESULT: PredictionResult = {
  width: 640,
  height: 480,
  threshold: 0.75,
  boxes: [
    {
      id: 1,
      xyxy: [0, 24, 100, 125],
      label: 'target',
      score: 0.91,
      verifier: 'joint-11',
      className: null,
      classScore: null,
    },
    {
      id: 3,
      xyxy: [510, 380, 640, 480],
      label: 'non-target',
      score: 0.75,
      verifier: null,
      className: null,
      classScore: null,
    },
  ],
  targetCount: 1,
  nonTargetCount: 1,
  rejectedBoxes: [],
  duplicateBoxes: [],
}

const EMPTY_RESULT: PredictionResult = {
  width: 640,
  height: 480,
  threshold: 0.75,
  boxes: [],
  targetCount: 0,
  nonTargetCount: 0,
  rejectedBoxes: [],
  duplicateBoxes: [],
}

const SECOND_RESULT: PredictionResult = {
  ...RESULT,
  width: 800,
  height: 600,
  boxes: [
    {
      id: 7,
      xyxy: [10, 20, 110, 140],
      label: 'target',
      score: 0.88,
      verifier: 'joint-13',
      className: null,
      classScore: null,
    },
    {
      id: 8,
      xyxy: [200, 210, 260, 280],
      label: 'target',
      score: 0.81,
      verifier: 'joint-11',
      className: null,
      classScore: null,
    },
  ],
  targetCount: 2,
  nonTargetCount: 0,
}

function pngFile(name = 'sample.png') {
  return new File([new Uint8Array([137, 80, 78, 71])], name, { type: 'image/png' })
}

async function upload(wrapper: ReturnType<typeof mount>, file: File) {
  const input = wrapper.get('[data-testid="upload-input"]')
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  await input.trigger('change')
  await flushPromises()
}

beforeEach(() => {
  mockedPredict.mockReset()
  mockedPredict.mockResolvedValue(RESULT)
})

describe('PredictionWorkbench', () => {
  it('上传成功后展示计数、框列表与阈值', async () => {
    const wrapper = mount(PredictionWorkbench)
    await upload(wrapper, pngFile())

    expect(mockedPredict).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-testid="count-target"]').text()).toBe('1')
    expect(wrapper.get('[data-testid="count-non-target"]').text()).toBe('1')
    expect(wrapper.get('[data-testid="threshold-value"]').text()).toBe('0.75')
    expect(wrapper.get('[data-testid="image-size"]').text()).toBe('640 × 480 px')
    expect(wrapper.find('[data-testid="box-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="box-3"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="current-file"]').text()).toContain('sample.png')
  })

  it('503 错误显示状态与 detail，计数保持占位符并允许重试', async () => {
    mockedPredict.mockRejectedValueOnce(new PredictError(503, '模型尚未就绪，请检查服务配置。'))
    const wrapper = mount(PredictionWorkbench)
    await upload(wrapper, pngFile())

    expect(wrapper.find('[data-testid="error-banner"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="error-title"]').text()).toContain('503')
    expect(wrapper.get('[data-testid="error-detail"]').text()).toContain('模型尚未就绪')
    expect(wrapper.get('[data-testid="count-target"]').text()).toBe('—')
    expect(wrapper.find('[data-testid="auto-box-list"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="retry-button"]').exists()).toBe(true)
  })

  it('本地校验拒绝非图片文件且不发起请求', async () => {
    const wrapper = mount(PredictionWorkbench)
    await upload(wrapper, new File(['not an image'], 'notes.txt', { type: 'text/plain' }))

    expect(mockedPredict).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="error-banner"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="error-detail"]').text()).toContain('不是支持的静态图片格式')
  })

  it('手动绘框计入待复核，确认与删除只影响复核统计', async () => {
    const wrapper = mount(PredictionWorkbench)
    await upload(wrapper, pngFile())

    const stage = wrapper.findComponent(ImageStage)
    stage.vm.$emit('draw', [10, 10, 60, 60])
    await flushPromises()

    expect(wrapper.get('[data-testid="count-review"]').text()).toBe('1')
    expect(wrapper.get('[data-testid="count-target"]').text()).toBe('1')
    expect(wrapper.get('[data-testid="count-non-target"]').text()).toBe('1')

    await wrapper.get('[data-testid="confirm-m-1"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="count-confirmed"]').text()).toBe('1')
    expect(wrapper.get('[data-testid="count-review"]').text()).toBe('1')

    await wrapper.get('[data-testid="delete-m-1"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="count-review"]').text()).toBe('0')
    expect(wrapper.find('[data-testid="manual-m-1"]').exists()).toBe(false)
  })

  it('合法空结果：两类计数为零并显示空列表提示', async () => {
    mockedPredict.mockResolvedValueOnce(EMPTY_RESULT)
    const wrapper = mount(PredictionWorkbench)
    await upload(wrapper, pngFile())

    expect(wrapper.get('[data-testid="count-target"]').text()).toBe('0')
    expect(wrapper.get('[data-testid="count-non-target"]').text()).toBe('0')
    expect(wrapper.get('[data-testid="auto-empty"]').text()).toContain('没有保留的自动检测框')
    expect(wrapper.find('[data-testid="error-banner"]').exists()).toBe(false)
  })

  it('失败后点击重试可恢复结果，且同一帧内重复点击只提交一次', async () => {
    const retryHandle: { resolve?: (value: PredictionResult) => void } = {}
    mockedPredict
      .mockRejectedValueOnce(new PredictError(503, '模型尚未就绪，请检查服务配置。'))
      .mockImplementationOnce(
        () =>
          new Promise<PredictionResult>((resolve) => {
            retryHandle.resolve = resolve
          }),
      )
    const wrapper = mount(PredictionWorkbench)
    await upload(wrapper, pngFile('retry.png'))

    const retryButton = wrapper.get('[data-testid="retry-button"]')
    // 模拟按钮消失前的两次快速点击：第二次必须被 loading 守卫拦截。
    await retryButton.trigger('click')
    await retryButton.trigger('click')
    await flushPromises()

    expect(mockedPredict).toHaveBeenCalledTimes(2)
    expect(wrapper.get('[data-testid="count-target"]').text()).toBe('—')
    expect(wrapper.find('[data-testid="retry-button"]').exists()).toBe(false)

    retryHandle.resolve?.(RESULT)
    await flushPromises()
    expect(wrapper.find('[data-testid="error-banner"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="count-target"]').text()).toBe('1')
    expect(wrapper.get('[data-testid="count-non-target"]').text()).toBe('1')
    expect(wrapper.get('[data-testid="current-file"]').text()).toContain('retry.png')
  })

  it('旧响应晚于新响应返回时被忽略，计数、列表与手动标记保持新图状态', async () => {
    const pending: Array<{
      file: File
      signal: AbortSignal | undefined
      resolve: (value: PredictionResult) => void
    }> = []
    mockedPredict.mockImplementation(
      (file, signal) =>
        new Promise<PredictionResult>((resolve) => {
          pending.push({ file, signal, resolve })
        }),
    )
    const wrapper = mount(PredictionWorkbench)
    await upload(wrapper, pngFile('first.png'))
    await upload(wrapper, pngFile('second.png'))

    expect(pending).toHaveLength(2)
    expect(pending[0].file.name).toBe('first.png')
    expect(pending[1].file.name).toBe('second.png')
    expect(pending[0].signal?.aborted).toBe(true)

    pending[1].resolve(SECOND_RESULT)
    await flushPromises()
    expect(wrapper.get('[data-testid="count-target"]').text()).toBe('2')
    expect(wrapper.get('[data-testid="count-non-target"]').text()).toBe('0')
    expect(wrapper.get('[data-testid="image-size"]').text()).toBe('800 × 600 px')
    expect(wrapper.find('[data-testid="box-7"]').exists()).toBe(true)

    // 第一张图的迟到响应此时才返回，不得覆盖第二张图的结果。
    pending[0].resolve(RESULT)
    await flushPromises()
    expect(wrapper.get('[data-testid="count-target"]').text()).toBe('2')
    expect(wrapper.get('[data-testid="count-non-target"]').text()).toBe('0')
    expect(wrapper.get('[data-testid="image-size"]').text()).toBe('800 × 600 px')
    expect(wrapper.find('[data-testid="box-7"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="box-1"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="current-file"]').text()).toContain('second.png')
    expect(wrapper.get('[data-testid="count-review"]').text()).toBe('0')
  })

  it('重新上传时先清空上一张图的结果与手动标记', async () => {
    const secondHandle: { resolve?: (value: PredictionResult) => void } = {}
    mockedPredict
      .mockResolvedValueOnce(RESULT)
      .mockImplementationOnce(
        () =>
          new Promise<PredictionResult>((resolve) => {
            secondHandle.resolve = resolve
          }),
      )
    const wrapper = mount(PredictionWorkbench)
    await upload(wrapper, pngFile('one.png'))

    const stage = wrapper.findComponent(ImageStage)
    stage.vm.$emit('draw', [10, 10, 60, 60])
    await flushPromises()
    expect(wrapper.get('[data-testid="count-review"]').text()).toBe('1')

    await upload(wrapper, pngFile('two.png'))
    expect(wrapper.get('[data-testid="count-target"]').text()).toBe('—')
    expect(wrapper.get('[data-testid="count-review"]').text()).toBe('—')
    expect(wrapper.find('[data-testid="box-1"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="manual-m-1"]').exists()).toBe(false)

    secondHandle.resolve?.(EMPTY_RESULT)
    await flushPromises()
    expect(wrapper.get('[data-testid="count-target"]').text()).toBe('0')
    expect(wrapper.get('[data-testid="count-review"]').text()).toBe('0')
  })

  it('移除当前图片会清空结果与手动标记，且移除后到达的旧响应不恢复页面', async () => {
    const handle: { resolve?: (value: PredictionResult) => void } = {}
    mockedPredict
      .mockResolvedValueOnce(RESULT)
      .mockImplementationOnce(
        () =>
          new Promise<PredictionResult>((resolve) => {
            handle.resolve = resolve
          }),
      )
    const wrapper = mount(PredictionWorkbench)
    expect(wrapper.find('[data-testid="clear-image"]').exists()).toBe(false)

    await upload(wrapper, pngFile('one.png'))
    wrapper.findComponent(ImageStage).vm.$emit('draw', [10, 10, 60, 60])
    await flushPromises()
    expect(wrapper.get('[data-testid="count-target"]').text()).toBe('1')
    expect(wrapper.get('[data-testid="count-review"]').text()).toBe('1')

    await upload(wrapper, pngFile('two.png'))
    wrapper.findComponent(ImageStage).vm.$emit('draw', [20, 20, 80, 80])
    await flushPromises()
    expect(wrapper.find('[data-testid="clear-image"]').exists()).toBe(true)
    await wrapper.get('[data-testid="clear-image"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="clear-image"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="current-file"]').text()).toBe('尚未选择文件')
    expect(wrapper.get('[data-testid="count-target"]').text()).toBe('—')
    expect(wrapper.get('[data-testid="count-non-target"]').text()).toBe('—')
    expect(wrapper.get('[data-testid="count-review"]').text()).toBe('—')
    expect(wrapper.find('[data-testid="manual-box-list"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="auto-empty"]').exists()).toBe(false)

    handle.resolve?.(SECOND_RESULT)
    await flushPromises()
    expect(wrapper.get('[data-testid="count-target"]').text()).toBe('—')
    expect(wrapper.get('[data-testid="count-review"]').text()).toBe('—')
    expect(wrapper.find('[data-testid="box-7"]').exists()).toBe(false)
  })

  it('选择样图会以 <id>.png 发起预测并替换当前文件', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        blob: async () => new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }),
      })),
    )
    const wrapper = mount(PredictionWorkbench)
    await wrapper.get('[data-testid="sample-s1-01"]').trigger('click')
    await flushPromises()

    expect(mockedPredict).toHaveBeenCalledTimes(1)
    const file = mockedPredict.mock.calls[0][0] as File
    expect(file.name).toBe('s1-01.png')
    expect(wrapper.get('[data-testid="current-file"]').text()).toContain('s1-01.png')
    expect(wrapper.get('[data-testid="sample-s1-01"]').attributes('aria-pressed')).toBe('true')
  })
})
