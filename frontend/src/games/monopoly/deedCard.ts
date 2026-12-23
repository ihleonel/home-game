/**
 * The title deed of a purchasable space, as the printed card shows it (pure).
 *
 * It reads the static deed economy and the board, and formats every figure with
 * ``formatMoney``. Nothing here decides a rule: the card prints the printed
 * values, and which rent is actually owed is still the server's decision.
 */

import { isPurchasable, spaceAt } from './board'
import type { ColorGroup, SpaceKind } from './board'
import {
  RAILROAD_MORTGAGE,
  RAILROAD_RENTS,
  UTILITY_DICE_MULTIPLIERS,
  UTILITY_MORTGAGE,
  deedFor,
  mortgageValue,
  purchasePrice,
} from './deeds'
import { GROUP_INITIALS, GROUP_LABELS, KIND_LABELS, formatMoney } from './display'

/** The official note printed under a street's figures. */
export const GROUP_NOTE =
  'Si un jugador posee todos los Solares de un grupo de color, el precio del alquiler se duplica en los Solares sin edificar de ese grupo.'

/** One line of the card: a label on the left and its printed value on the right. */
export type DeedRow = { label: string; value: string }

/** The colour band of a street: the group, its Spanish name and initials. */
export type DeedBand = { group: ColorGroup; label: string; initials: string }

/** Everything the card paints, already formatted and in printed order. */
export type DeedCardModel = {
  header: 'TÍTULO DE PROPIEDAD'
  index: number
  name: string
  kind: SpaceKind
  kindLabel: string
  /** ``null`` for a railroad and a utility: they have no colour group. */
  band: DeedBand | null
  price: string
  rows: DeedRow[]
  footer: DeedRow[]
  /** The group rule, for a street only; ``null`` otherwise. */
  note: string | null
}

/**
 * Build the card of the purchasable space at ``index``.
 *
 * Throws for a space nobody can buy: it has no title deed to print.
 */
export function deedCardModel(index: number): DeedCardModel {
  const space = spaceAt(index)
  if (!isPurchasable(space)) {
    throw new Error(`space ${index} (${space.name}) has no title deed`)
  }
  const base = {
    header: 'TÍTULO DE PROPIEDAD' as const,
    index,
    name: space.name,
    kind: space.kind,
    kindLabel: KIND_LABELS[space.kind],
    price: formatMoney(purchasePrice(index)),
  }

  if (space.kind === 'street') {
    const deed = deedFor(index)
    const group = space.group as ColorGroup
    const build = (label: string, value: number): DeedRow => ({
      label,
      value: formatMoney(value),
    })
    return {
      ...base,
      band: { group, label: GROUP_LABELS[group], initials: GROUP_INITIALS[group] },
      rows: [
        build('Alquiler', deed.baseRent),
        build('Con grupo completo', deed.setRent),
        build('Con 1 casa', deed.houseRents[0]),
        build('Con 2 casas', deed.houseRents[1]),
        build('Con 3 casas', deed.houseRents[2]),
        build('Con 4 casas', deed.houseRents[3]),
        build('Con HOTEL', deed.hotelRent),
      ],
      footer: [
        build('Valor hipotecario', mortgageValue(index)),
        build('Precio de cada casa', deed.houseCost),
        build('Precio de cada hotel', deed.houseCost),
      ],
      note: GROUP_NOTE,
    }
  }

  if (space.kind === 'railroad') {
    const names = ['1 ferrocarril', '2 ferrocarriles', '3 ferrocarriles', '4 ferrocarriles']
    return {
      ...base,
      band: null,
      rows: RAILROAD_RENTS.map((rent, count) => ({
        label: names[count],
        value: formatMoney(rent),
      })),
      footer: [{ label: 'Valor hipotecario', value: formatMoney(RAILROAD_MORTGAGE) }],
      note: null,
    }
  }

  // A utility: the rent is a multiple of the dice, not a sum of money.
  const services = ['1 servicio', '2 servicios']
  return {
    ...base,
    band: null,
    rows: UTILITY_DICE_MULTIPLIERS.map((multiplier, count) => ({
      label: `Con ${services[count]}`,
      value: `${multiplier} veces la tirada`,
    })),
    footer: [{ label: 'Valor hipotecario', value: formatMoney(UTILITY_MORTGAGE) }],
    note: null,
  }
}
