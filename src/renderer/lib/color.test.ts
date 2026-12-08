import { describe, expect, it } from 'vitest'
import { hexToRgba, parseHex } from './color'

describe('parseHex', () => {
  it('parses 3, 4, 6 and 8 digit hex', () => {
    expect(parseHex('#fff')).toEqual({ r: 255, g: 255, b: 255, a: 1 })
    expect(parseHex('#0a0e1a')).toEqual({ r: 10, g: 14, b: 26, a: 1 })
    expect(parseHex('#00000080')?.a).toBeCloseTo(128 / 255)
    expect(parseHex('#f008')?.r).toBe(255)
  })
  it('rejects invalid input', () => {
    expect(parseHex('red')).toBeNull()
    expect(parseHex('#12345')).toBeNull()
    expect(parseHex('')).toBeNull()
  })
})

describe('hexToRgba', () => {
  it('applies the alpha', () => {
    expect(hexToRgba('#0a0e1a', 0.75)).toBe('rgba(10, 14, 26, 0.75)')
    expect(hexToRgba('#fff', 0.5)).toBe('rgba(255, 255, 255, 0.5)')
  })
  it('multiplies an existing alpha and clamps', () => {
    expect(hexToRgba('#00000080', 1)).toBe('rgba(0, 0, 0, 0.502)')
    expect(hexToRgba('#000', 3)).toBe('rgba(0, 0, 0, 1)')
  })
  it('falls back for invalid hex', () => {
    expect(hexToRgba('nope', 0.5)).toBe('transparent')
    expect(hexToRgba('nope', 0.5, 'rgba(0,0,0,0.5)')).toBe('rgba(0,0,0,0.5)')
  })
})
