import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ImageStage from './ImageStage.vue'
import type { PredictionResult } from '../lib/types'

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
  ],
  targetCount: 1,
  nonTargetCount: 0,
  rejectedBoxes: [],
  duplicateBoxes: [],
}

/** 宽屏（左右留白）与窄屏（上下留白）下，图片实际显示区域相对容器的位置。 */
const CASES = [
  {
    name: '宽屏左右留白',
    container: { width: 1200, height: 700, padding: 12 },
    frame: { left: 149.3333, top: 12, width: 901.3333, height: 676 },
  },
  {
    name: '窄屏上下留白',
    container: { width: 390, height: 700, padding: 12 },
    frame: { left: 12, top: 212.75, width: 366, height: 274.5 },
  },
]

describe('ImageStage 坐标映射', () => {
  it.each(CASES)('$name：拖拽事件扣除留白后映射回原图像素', async ({ container, frame }) => {
    const wrapper = mount(ImageStage, {
      props: {
        imageUrl: 'blob:test-image',
        imageName: 'sample.png',
        result: RESULT,
        manualBoxes: [],
        selected: null,
        mode: 'draw',
        loading: false,
        style: `width:${container.width}px`,
      },
      attachTo: document.body,
    })
    await flushPromises()

    const frameEl = wrapper.get('.image-frame').element as HTMLElement
    frameEl.getBoundingClientRect = () =>
      ({
        ...frame,
        x: frame.left,
        y: frame.top,
        right: frame.left + frame.width,
        bottom: frame.top + frame.height,
        toJSON: () => ({}),
      }) as DOMRect

    const overlay = wrapper.get('[data-testid="box-overlay"]')
    const from = {
      x: frame.left + frame.width * 0.25,
      y: frame.top + frame.height * 0.25,
    }
    const to = {
      x: frame.left + frame.width * 0.75,
      y: frame.top + frame.height * 0.75,
    }

    await overlay.trigger('pointerdown', { button: 0, pointerId: 1, clientX: from.x, clientY: from.y })
    await overlay.trigger('pointermove', { pointerId: 1, clientX: to.x, clientY: to.y })
    await overlay.trigger('pointerup', { pointerId: 1, clientX: to.x, clientY: to.y })

    const drawn = wrapper.emitted('draw')
    expect(drawn).toBeTruthy()
    expect(drawn?.[0]?.[0]).toEqual([160, 120, 480, 360])
    wrapper.unmount()
  })
})
