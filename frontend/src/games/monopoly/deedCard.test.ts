import { describe, expect, it } from 'vitest'
import { deedCardModel } from './deedCard'

describe('the title deed model of a street', () => {
  // Boardwalk (39): the most expensive street, so every printed figure is a
  // four-digit or a three-digit dollar amount, which exercises the grouping.
  const model = deedCardModel(39)

  it('names the card and the space', () => {
    expect(model.header).toBe('TÍTULO DE PROPIEDAD')
    expect(model.name).toBe('Boardwalk')
    expect(model.kind).toBe('street')
    expect(model.kindLabel).toBe('Calle')
  })

  it('paints the colour band with the group label and initials', () => {
    expect(model.band).toEqual({ group: 'dark_blue', label: 'Azul oscuro', initials: 'AZ' })
  })

  it('prints the purchase price', () => {
    expect(model.price).toBe('$400')
  })

  it('prints the rent rows from the deed, in the printed order', () => {
    expect(model.rows).toEqual([
      { label: 'Alquiler', value: '$50' },
      { label: 'Con grupo completo', value: '$100' },
      { label: 'Con 1 casa', value: '$200' },
      { label: 'Con 2 casas', value: '$600' },
      { label: 'Con 3 casas', value: '$1.400' },
      { label: 'Con 4 casas', value: '$1.700' },
      { label: 'Con HOTEL', value: '$2.000' },
    ])
  })

  it('prints the mortgage value and the building prices in the footer', () => {
    expect(model.footer).toEqual([
      { label: 'Valor hipotecario', value: '$200' },
      { label: 'Precio de cada casa', value: '$200' },
      { label: 'Precio de cada hotel', value: '$200' },
    ])
  })

  it('carries the official group rule as the note', () => {
    expect(model.note).toBe(
      'Si un jugador posee todos los Solares de un grupo de color, el precio del alquiler se duplica en los Solares sin edificar de ese grupo.',
    )
  })

  it('formats a cheap street with the same grouping rules', () => {
    // Mediterranean (1): a two-digit rent and no thousands separator.
    const cheap = deedCardModel(1)
    expect(cheap.price).toBe('$60')
    expect(cheap.rows[0]).toEqual({ label: 'Alquiler', value: '$2' })
    expect(cheap.rows[6]).toEqual({ label: 'Con HOTEL', value: '$250' })
    expect(cheap.band).toEqual({ group: 'brown', label: 'Marrón', initials: 'MA' })
  })
})

describe('the title deed model of a railroad', () => {
  const model = deedCardModel(5)

  it('has no colour band and names its kind in Spanish', () => {
    expect(model.name).toBe('Ferrocarril Reading')
    expect(model.kindLabel).toBe('Ferrocarril')
    expect(model.band).toBeNull()
  })

  it('prints the price and the rent by the number of railroads', () => {
    expect(model.price).toBe('$200')
    expect(model.rows).toEqual([
      { label: '1 ferrocarril', value: '$25' },
      { label: '2 ferrocarriles', value: '$50' },
      { label: '3 ferrocarriles', value: '$100' },
      { label: '4 ferrocarriles', value: '$200' },
    ])
  })

  it('prints only the mortgage value and no group note', () => {
    expect(model.footer).toEqual([{ label: 'Valor hipotecario', value: '$100' }])
    expect(model.note).toBeNull()
  })
})

describe('the title deed model of a utility', () => {
  const model = deedCardModel(12)

  it('names the utility and prints its price', () => {
    expect(model.name).toBe('Compañía Eléctrica')
    expect(model.kindLabel).toBe('Servicio')
    expect(model.band).toBeNull()
    expect(model.price).toBe('$150')
  })

  it('prints the dice multipliers with Spanish labels', () => {
    expect(model.rows).toEqual([
      { label: 'Con 1 servicio', value: '4 veces la tirada' },
      { label: 'Con 2 servicios', value: '10 veces la tirada' },
    ])
  })

  it('prints only the mortgage value and no group note', () => {
    expect(model.footer).toEqual([{ label: 'Valor hipotecario', value: '$75' }])
    expect(model.note).toBeNull()
  })
})

describe('the title deed model of a space with no deed', () => {
  it('refuses a space that cannot be bought', () => {
    expect(() => deedCardModel(0)).toThrow()
    expect(() => deedCardModel(2)).toThrow()
  })
})
