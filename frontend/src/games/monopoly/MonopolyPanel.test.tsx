import { Fragment, isValidElement } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { MatchSeatRosterEntry } from '../matchRoster'
import type { MatchState } from '../registry'
import { BOARD } from './board'
import { inkPath } from './figurePath'
import { SEAT_TONES } from './display'
import type { ArrivalPhase } from './arrival'
import { MonopolyPanel, MonopolyPanelLayout } from './MonopolyPanel'
import type { CapitalStrip } from './MonopolyPanel'
import type { MonopolyPane } from './panes'
import type { MonopolyTradeDraft } from './trade'
import type { CashMotion } from './cashMotion'
import type { MonopolyAction, MonopolyOffer, MonopolyPlayer, MonopolyView } from './view'

const roster: MatchSeatRosterEntry[] = [
  {
    seat_id: 'seat-0',
    index: 0,
    display_name: 'Ana',
    game_marker: 'sombrero',
    game_marker_label: 'Sombrero',
  },
  {
    seat_id: 'seat-1',
    index: 1,
    display_name: 'Beto',
    game_marker: 'perro',
    game_marker_label: 'Perro',
  },
]

function player(overrides: Partial<MonopolyPlayer> & { seat: string }): MonopolyPlayer {
  return {
    cash: 1500,
    position: 0,
    properties: [],
    in_jail: false,
    jail_turns: 0,
    jail_cards: 0,
    eliminated: false,
    ...overrides,
  }
}

function view(overrides: Partial<MonopolyView> = {}): MonopolyView {
  return {
    finished: false,
    winner: null,
    phase: 'awaiting_roll',
    turn: 'seat-0',
    players: [player({ seat: 'seat-0' }), player({ seat: 'seat-1', cash: 1200, position: 5 })],
    owners: {},
    last_roll: null,
    rolls: [],
    pending: null,
    decks: null,
    last_card: null,
    buildings: {},
    mortgaged: {},
    bank: null,
    debt: null,
    auction: null,
    offers: [],
    actions: [],
    you: 'seat-0',
    ...overrides,
  }
}

function matchFor(rawView: MonopolyView): MatchState<MonopolyView> {
  return { matchRef: 'match-1', seatIndex: 0, version: 3, roster, view: rawView }
}

type LayoutProps = Parameters<typeof MonopolyPanelLayout>[0]

/** The draft the negotiation block composes (S11), empty by default. */
function tradeDraft(overrides: Partial<MonopolyTradeDraft> = {}): MonopolyTradeDraft {
  return { receiver: null, give: [], want: [], giveCash: 0, wantCash: 0, ...overrides }
}

type LayoutOptions = {
  busy?: boolean
  onAction?: (name: string, value: string | null) => void
  onSelect?: (index: number) => void
  trade?: MonopolyTradeDraft
  onTradeChange?: (next: MonopolyTradeDraft) => void
  activeView?: MonopolyPane
  onViewChange?: (next: MonopolyPane) => void
  boardScene?: ReactNode
  sceneRotation?: { angle: number; onRotate: (direction: 1 | -1) => void }
  selected?: number | null
  capital?: CapitalStrip
  arrival?: ArrivalPhase
}

function layoutProps(rawView: MonopolyView, options: LayoutOptions = {}): LayoutProps {
  return {
    match: matchFor(rawView),
    busy: options.busy ?? false,
    onAction: options.onAction ?? (() => {}),
    selected: options.selected ?? null,
    onSelect: options.onSelect ?? (() => {}),
    trade: options.trade ?? tradeDraft(),
    onTradeChange: options.onTradeChange ?? (() => {}),
    activeView: options.activeView ?? 'tablero',
    onViewChange: options.onViewChange ?? (() => {}),
    boardScene: options.boardScene,
    sceneRotation: options.sceneRotation,
    capital: options.capital,
    arrival: options.arrival,
  }
}

/**
 * Collect the rendered host elements of a component tree.
 *
 * The panel's stateful wrapper cannot be invoked directly (it calls
 * ``useState``), so the click tests go through the pure layout it renders. The
 * walk is the same one the other game suites use: expand function components by
 * calling them, record host elements as-is.
 */
function hostElements(node: ReactNode, found: ReactElement[] = []): ReactElement[] {
  if (Array.isArray(node)) {
    for (const child of node) hostElements(child, found)
    return found
  }
  if (!isValidElement(node)) return found
  const component = node.type
  if (typeof component === 'function') {
    const rendered = (component as (p: unknown) => ReactElement)(node.props)
    hostElements(rendered, found)
    return found
  }
  found.push(node)
  const elementProps = node.props as { children?: ReactNode }
  hostElements(elementProps.children, found)
  return found
}

function panelMarkup(
  rawView: MonopolyView,
  options: LayoutOptions = {},
): string {
  return renderToStaticMarkup(<MonopolyPanelLayout {...layoutProps(rawView, options)} />)
}

/** The class names of one host element, split the way the app builds them. */
function classesOf(element: ReactElement): string[] {
  return ((element.props as { className?: string }).className ?? '').split(/\s+/)
}

/**
 * The host elements the player can actually see.
 *
 * It differs from ``hostElements`` in one thing: the walk never enters a subtree
 * that carries ``hidden``, which is what the browser does. That is what lets a
 * test tell "the panel renders this block somewhere" from "the player can reach
 * it in the view that is open".
 */
function visibleElements(node: ReactNode, found: ReactElement[] = []): ReactElement[] {
  if (Array.isArray(node)) {
    for (const child of node) visibleElements(child, found)
    return found
  }
  if (!isValidElement(node)) return found
  if ((node.props as { hidden?: boolean }).hidden === true) return found
  const component = node.type
  if (typeof component === 'function') {
    visibleElements((component as (p: unknown) => ReactElement)(node.props), found)
    return found
  }
  found.push(node)
  visibleElements((node.props as { children?: ReactNode }).children, found)
  return found
}

/**
 * The property-card buttons of each wallet card, in the order the cards are
 * drawn (S14).
 *
 * One array per card, so a test can say *which* card holds a button and not just
 * that the button exists somewhere in the panel.
 */
function cardButtonsByCard(rawView: MonopolyView, options: LayoutOptions = {}): string[][] {
  const tree = MonopolyPanelLayout(layoutProps(rawView, options))
  return hostElements(tree)
    .filter((element) => classesOf(element).includes('monopoly-property'))
    .map((card) =>
      hostElements(card)
        .filter((element) => classesOf(element).includes('monopoly-property-action'))
        .map(textOf),
    )
}

function actionButtons(
  rawView: MonopolyView,
  options: LayoutOptions = {},
): ReactElement[] {
  const tree = MonopolyPanelLayout(layoutProps(rawView, options))
  return hostElements(tree).filter((element) => {
    if (element.type !== 'button') return false
    const className = (element.props as { className?: string }).className ?? ''
    return className.includes('monopoly-action')
  })
}

function textOf(button: ReactElement): string {
  const children = (button.props as { children?: ReactNode }).children
  return typeof children === 'string' ? children : ''
}

/** Every host element carrying ``className``, reached through the pure layout. */
function elementsWithClass(
  rawView: MonopolyView,
  className: string,
  options: LayoutOptions = {},
): ReactElement[] {
  const tree = MonopolyPanelLayout(layoutProps(rawView, options))
  return hostElements(tree).filter((element) => {
    const classes = ((element.props as { className?: string }).className ?? '').split(/\s+/)
    return classes.includes(className)
  })
}

/** Every host element carrying ``role``, reached through the pure layout. */
function elementsWithRole(
  rawView: MonopolyView,
  role: string,
  options: LayoutOptions = {},
): ReactElement[] {
  const tree = MonopolyPanelLayout(layoutProps(rawView, options))
  return hostElements(tree).filter(
    (element) => (element.props as { role?: string }).role === role,
  )
}

function buttonWithLabel(buttons: ReactElement[], label: string): ReactElement {
  const button = buttons.find((element) => textOf(element) === label)
  if (!button) throw new Error(`no action button labelled ${label}`)
  return button
}

describe('the monopoly player panel', () => {
  it('renders every offered action with the server prompt as its label', () => {
    const actions: MonopolyAction[] = [
      { name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false },
      { name: 'end_turn', prompt: 'Terminá el turno', options: [], freeform: false },
    ]
    const page = panelMarkup(view({ actions }))

    expect(page).toContain('Tirá los dados')
    expect(page).toContain('Terminá el turno')
    expect(actionButtons(view({ actions }))).toHaveLength(2)
  })

  it('submits an offered action without a value as null', () => {
    const onAction = vi.fn()
    const actions: MonopolyAction[] = [{ name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false }]
    const button = buttonWithLabel(actionButtons(view({ actions }), { onAction }), 'Tirá los dados')

    ;(button.props as { onClick: () => void }).onClick()

    expect(onAction).toHaveBeenCalledTimes(1)
    expect(onAction).toHaveBeenCalledWith('roll', null)
  })

  it('renders one button per option and submits the option the server offered', () => {
    const onAction = vi.fn()
    const actions: MonopolyAction[] = [
      {
        name: 'pay_income_tax',
        prompt: 'Elegí cómo pagar',
        options: ['fixed', 'percent'],
        freeform: false,
      },
    ]
    const buttons = actionButtons(view({ actions }), { onAction })

    expect(buttons).toHaveLength(2)
    expect(textOf(buttons[0])).toBe('Elegí cómo pagar: fixed')
    expect(textOf(buttons[1])).toBe('Elegí cómo pagar: percent')

    ;(buttons[1].props as { onClick: () => void }).onClick()

    expect(onAction).toHaveBeenCalledWith('pay_income_tax', 'percent')
  })

  it('renders no action button when the server offered none', () => {
    const page = panelMarkup(view())
    const away = view({ you: undefined })

    expect(actionButtons(view())).toHaveLength(0)
    expect(actionButtons(away)).toHaveLength(0)
    expect(page).not.toContain('monopoly-actions-block')
  })

  it('disables every action button while the match is busy', () => {
    const actions: MonopolyAction[] = [
      { name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false },
      { name: 'pay_income_tax', prompt: 'Elegí cómo pagar', options: ['fixed', 'percent'], freeform: false },
    ]
    const buttons = actionButtons(view({ actions }), { busy: true })

    expect(buttons).toHaveLength(3)
    expect(
      buttons.every((button) => (button.props as { disabled?: boolean }).disabled === true),
    ).toBe(true)
  })

  it('shows the own seat capital with its label clipped out of sight', () => {
    const page = panelMarkup(view())

    expect(page).toContain('monopoly-own-cash">$1.500<')
    expect(page).toContain('<dt class="monopoly-visually-hidden">Capital</dt>')
  })

  it('shows how many jail cards the own seat holds', () => {
    const seated = view({
      players: [player({ seat: 'seat-0', jail_cards: 2 }), player({ seat: 'seat-1' })],
    })
    const page = panelMarkup(seated)

    expect(page).toContain('Cartas de «Salí de la cárcel gratis»')
    expect(page).toContain('monopoly-own-jail-cards">2<')
  })

  it('leaves the deck counts to the table and never repeats them in a pane', () => {
    const page = panelMarkup(view({ decks: { chance: 14, community_chest: 9 } }))

    // S1 of ``monopoly-cards.md`` publishes ``decks`` so the table draws the
    // thickness of each pile; the pane that holds the decisions is not the
    // table, so a number here would be the same fact printed twice (X8).
    expect(page).not.toContain('monopoly-deck-count')
    expect(page).not.toContain('Mazos')
  })

  it('shows the auction space, the high bid, its holder and who is still to bid', () => {
    const page = panelMarkup(
      view({
        auction: { space: 3, high_bid: 70, high_bidder: 'seat-1', waiting_for: ['seat-0'] },
      }),
    )

    expect(page).toContain('monopoly-auction-space">Avenida Báltica<')
    expect(page).toContain('monopoly-auction-bid">$70<')
    expect(page).toContain('monopoly-auction-bidder">Beto<')
    expect(page).toContain('Esperando la puja de Ana.')
  })

  it('says there are no bids yet when nobody has bid', () => {
    const page = panelMarkup(
      view({
        auction: { space: 3, high_bid: 0, high_bidder: null, waiting_for: ['seat-0', 'seat-1'] },
      }),
    )

    expect(page).toContain('Todavía no hay pujas.')
    expect(page).not.toContain('monopoly-auction-bidder')
  })

  it('shows the bidder as the viewer when it is the viewer own seat', () => {
    const page = panelMarkup(
      view({
        auction: { space: 3, high_bid: 70, high_bidder: 'seat-0', waiting_for: ['seat-1'] },
      }),
    )

    expect(page).toContain('monopoly-auction-bidder">Ana (tú)<')
  })

  it('renders no auction block when there is no auction', () => {
    const page = panelMarkup(view({ auction: null }))

    expect(page).not.toContain('monopoly-auction')
    expect(page).not.toContain('Subasta')
  })

  it('renders the server bid options and the pass without adding an auction control', () => {
    const actions: MonopolyAction[] = [
      { name: 'bid', prompt: 'Pujá', options: ['10', '20', '50'], freeform: false },
      { name: 'pass', prompt: 'Pasá la subasta.', options: [], freeform: false },
    ]
    const open = view({
      auction: { space: 3, high_bid: 0, high_bidder: null, waiting_for: ['seat-0', 'seat-1'] },
      actions,
    })
    const buttons = actionButtons(open)

    expect(buttons).toHaveLength(4)
    expect(textOf(buttonWithLabel(buttons, 'Pujá: 10'))).toBe('Pujá: 10')
    expect(textOf(buttonWithLabel(buttons, 'Pujá: 20'))).toBe('Pujá: 20')
    expect(textOf(buttonWithLabel(buttons, 'Pujá: 50'))).toBe('Pujá: 50')
    expect(textOf(buttonWithLabel(buttons, 'Pasá la subasta.'))).toBe('Pasá la subasta.')
  })

  it('draws a build option as the space name and the price of one more level', () => {
    const actions: MonopolyAction[] = [
      { name: 'build', prompt: 'Construí', options: ['1', '3'], freeform: false },
    ]
    const buttons = actionButtons(view({ actions }))

    expect(buttons).toHaveLength(2)
    expect(textOf(buttons[0])).toBe('Construí en Avenida Mediterráneo · $50')
    expect(textOf(buttons[1])).toBe('Construí en Avenida Báltica · $50')
  })

  it('draws a sell option as the space name and half the house cost', () => {
    const actions: MonopolyAction[] = [
      { name: 'sell', prompt: 'Vendé', options: ['11', '39'], freeform: false },
    ]
    const buttons = actionButtons(view({ actions }))

    expect(buttons).toHaveLength(2)
    expect(textOf(buttons[0])).toBe('Vendé en St. Charles Place · +$50')
    expect(textOf(buttons[1])).toBe('Vendé en Boardwalk · +$100')
  })

  it('prices a build from the level the property already has', () => {
    // One more level costs one house cost whichever side of the hotel line it
    // is on; the label never becomes the property's total development value.
    const actions: MonopolyAction[] = [{ name: 'build', prompt: 'Construí', options: ['1'], freeform: false }]
    const built = view({ actions, buildings: { '1': 4 } })

    expect(textOf(actionButtons(built)[0])).toBe('Construí en Avenida Mediterráneo · $50')
  })

  it('submits the board index the server offered for build and sell', () => {
    const onAction = vi.fn()
    const actions: MonopolyAction[] = [
      { name: 'build', prompt: 'Construí', options: ['1'], freeform: false },
      { name: 'sell', prompt: 'Vendé', options: ['3'], freeform: false },
    ]
    const buttons = actionButtons(view({ actions }), { onAction })

    ;(buttons[0].props as { onClick: () => void }).onClick()
    ;(buttons[1].props as { onClick: () => void }).onClick()

    expect(onAction).toHaveBeenCalledWith('build', '1')
    expect(onAction).toHaveBeenCalledWith('sell', '3')
  })

  it('falls back to the raw option when a build option is not a board index', () => {
    const actions: MonopolyAction[] = [{ name: 'build', prompt: 'Construí', options: ['nope'], freeform: false }]
    const buttons = actionButtons(view({ actions }))

    expect(buttons).toHaveLength(1)
    expect(textOf(buttons[0])).toBe('Construí: nope')
  })

  it('draws a mortgage option as the space name and the cash it raises', () => {
    const actions: MonopolyAction[] = [
      { name: 'mortgage', prompt: 'Hipotecá', options: ['1', '5'], freeform: false },
    ]
    const buttons = actionButtons(view({ actions }))

    expect(buttons).toHaveLength(2)
    expect(textOf(buttons[0])).toBe('Hipotecá en Avenida Mediterráneo · +$30')
    expect(textOf(buttons[1])).toBe('Hipotecá en Ferrocarril Reading · +$100')
  })

  it('draws an unmortgage option as the space name and the cash it costs', () => {
    const actions: MonopolyAction[] = [
      { name: 'unmortgage', prompt: 'Levantá la hipoteca', options: ['37', '39'], freeform: false },
    ]
    const buttons = actionButtons(view({ actions }))

    expect(buttons).toHaveLength(2)
    expect(textOf(buttons[0])).toBe('Levantá la hipoteca en Park Place · −$193')
    expect(textOf(buttons[1])).toBe('Levantá la hipoteca en Boardwalk · −$220')
  })

  it('submits the board index the server offered for mortgage and unmortgage', () => {
    const onAction = vi.fn()
    const actions: MonopolyAction[] = [
      { name: 'mortgage', prompt: 'Hipotecá', options: ['1'], freeform: false },
      { name: 'unmortgage', prompt: 'Levantá la hipoteca', options: ['39'], freeform: false },
    ]
    const buttons = actionButtons(view({ actions }), { onAction })

    ;(buttons[0].props as { onClick: () => void }).onClick()
    ;(buttons[1].props as { onClick: () => void }).onClick()

    expect(onAction).toHaveBeenCalledWith('mortgage', '1')
    expect(onAction).toHaveBeenCalledWith('unmortgage', '39')
  })

  it('falls back to the raw option when a mortgage option is not a purchasable index', () => {
    const actions: MonopolyAction[] = [
      { name: 'mortgage', prompt: 'Hipotecá', options: ['nope', '2'], freeform: false },
    ]
    const buttons = actionButtons(view({ actions }))

    expect(textOf(buttons[0])).toBe('Hipotecá: nope')
    expect(textOf(buttons[1])).toBe('Hipotecá: 2')
  })

  it('draws the four property actions on the card of the property they act on', () => {
    const seated = view({
      players: [player({ seat: 'seat-0', properties: [1, 5] }), player({ seat: 'seat-1' })],
      // All four on the same property is not a legal board position; the fixture
      // offers them together on purpose, because what this test pins is the
      // order a card draws them in and which card takes each one.
      actions: [
        { name: 'build', prompt: 'Construí', options: ['1'], freeform: false },
        { name: 'sell', prompt: 'Vendé', options: ['1'], freeform: false },
        { name: 'mortgage', prompt: 'Hipotecá', options: ['1', '5'], freeform: false },
        { name: 'unmortgage', prompt: 'Levantá la hipoteca', options: ['1'], freeform: false },
      ],
    })

    expect(cardButtonsByCard(seated)).toEqual([
      ['Construí · $50', 'Vendé · +$25', 'Hipotecá · +$30', 'Levantá la hipoteca · −$33'],
      ['Hipotecá · +$100'],
    ])
  })

  it('prices a card build from the level the property already has', () => {
    const seated = view({
      players: [player({ seat: 'seat-0', properties: [1] }), player({ seat: 'seat-1' })],
      actions: [{ name: 'build', prompt: 'Construí', options: ['1'], freeform: false }],
      buildings: { '1': 4 },
    })

    expect(cardButtonsByCard(seated)).toEqual([['Construí · $50']])
  })

  it('submits the offered index from the card button', () => {
    const onAction = vi.fn()
    const seated = view({
      players: [player({ seat: 'seat-0', properties: [1, 5] }), player({ seat: 'seat-1' })],
      actions: [{ name: 'mortgage', prompt: 'Hipotecá', options: ['1', '5'], freeform: false }],
    })
    const buttons = elementsWithClass(seated, 'monopoly-property-action', { onAction })

    ;(buttons[1].props as { onClick: () => void }).onClick()

    expect(onAction).toHaveBeenCalledWith('mortgage', '5')
  })

  it('splits one action between the card and the strip', () => {
    const seated = view({
      players: [player({ seat: 'seat-0', properties: [1] }), player({ seat: 'seat-1' })],
      actions: [{ name: 'mortgage', prompt: 'Hipotecá', options: ['1', '5'], freeform: false }],
    })

    // The seat owns 1 and not 5, so the card for 1 takes its option and the
    // strip keeps the other one: an option no card can place is never dropped.
    expect(cardButtonsByCard(seated)).toEqual([['Hipotecá · +$30']])
    expect(actionButtons(seated).map(textOf)).toEqual(['Hipotecá en Ferrocarril Reading · +$100'])
  })

  it('leaves a build option that is not a street in the strip', () => {
    const seated = view({
      players: [player({ seat: 'seat-0', properties: [5] }), player({ seat: 'seat-1' })],
      actions: [{ name: 'build', prompt: 'Construí', options: ['5'], freeform: false }],
    })

    // Building is a street-only rule, so a railroad's card cannot price the
    // option and it stays a strip button instead of leaving the screen.
    expect(cardButtonsByCard(seated)).toEqual([[]])
    expect(actionButtons(seated).map(textOf)).toEqual(['Construí: 5'])
  })

  it('keeps the turn actions in the strip while the cards take theirs', () => {
    const seated = view({
      players: [player({ seat: 'seat-0', properties: [1] }), player({ seat: 'seat-1' })],
      actions: [
        { name: 'mortgage', prompt: 'Hipotecá', options: ['1'], freeform: false },
        { name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false },
        { name: 'end_turn', prompt: 'Terminá el turno', options: [], freeform: false },
      ],
    })

    expect(actionButtons(seated).map(textOf)).toEqual(['Tirá los dados', 'Terminá el turno'])
    expect(cardButtonsByCard(seated)).toEqual([['Hipotecá · +$30']])
  })

  it('draws no actions block when every offered action belongs to a card', () => {
    const seated = view({
      players: [player({ seat: 'seat-0', properties: [1] }), player({ seat: 'seat-1' })],
      actions: [{ name: 'mortgage', prompt: 'Hipotecá', options: ['1'], freeform: false }],
    })
    const page = panelMarkup(seated)

    expect(page).toContain('monopoly-property-actions')
    expect(page).not.toContain('monopoly-actions-block')
  })

  it('shows the development level of each built own property', () => {
    const seated = view({
      players: [player({ seat: 'seat-0', properties: [1, 3, 6] }), player({ seat: 'seat-1' })],
      buildings: { '1': 2, '3': 5 },
    })
    const page = panelMarkup(seated)

    expect(page).toContain('2 casas')
    expect(page).toContain('Hotel')
    // Only the two built properties get a level; the third stays bare.
    expect(page.match(/monopoly-property-level/g)).toHaveLength(2)
  })

  it('shows a mortgaged badge on a mortgaged own property', () => {
    const seated = view({
      players: [player({ seat: 'seat-0', properties: [1, 3] }), player({ seat: 'seat-1' })],
      mortgaged: { '1': true },
    })
    const page = panelMarkup(seated)

    expect(page).toContain('monopoly-property-mortgaged')
    expect(page).toContain('Hipotecada')
    // Only the mortgaged property wears the badge; its sister stays bare.
    expect(page.match(/monopoly-property-mortgaged/g)).toHaveLength(1)
  })

  it('shows the open debt with the amount and the player creditor', () => {
    const raising = view({
      phase: 'raising_cash',
      debt: { seat: 'seat-0', creditor: 'seat-1', amount: 420 },
    })
    const page = panelMarkup(raising)

    expect(page).toContain('monopoly-debt')
    // The creditor reads as its display name, the way the auction and the
    // roster already name every seat, never as a raw seat id.
    expect(page).toContain('Deuda: $420 con Beto')
  })

  it('shows a debt to the bank as owing the bank', () => {
    const raising = view({
      phase: 'raising_cash',
      debt: { seat: 'seat-0', creditor: null, amount: 50 },
    })

    expect(panelMarkup(raising)).toContain('Deuda: $50 con el banco')
  })

  it('shows no debt block outside the raising cash phase', () => {
    const owed = view({ debt: { seat: 'seat-0', creditor: null, amount: 50 } })

    expect(panelMarkup(owed)).not.toContain('monopoly-debt')
  })

  it('shows no debt block when the raising cash phase carries no debt record', () => {
    expect(panelMarkup(view({ phase: 'raising_cash', debt: null }))).not.toContain('monopoly-debt')
  })

  it('places the debt block above the actions so the pay button has context', () => {
    const raising = view({
      phase: 'raising_cash',
      debt: { seat: 'seat-0', creditor: null, amount: 50 },
      actions: [{ name: 'pay_debt', prompt: 'Pagá la deuda', options: [], freeform: false }],
    })
    const page = panelMarkup(raising)

    expect(page.indexOf('monopoly-debt')).toBeGreaterThan(-1)
    expect(page.indexOf('monopoly-debt')).toBeLessThan(page.indexOf('monopoly-actions-block'))
  })

  it('shows the bank block with the houses and hotels left in the box', () => {
    const page = panelMarkup(view({ bank: { houses: 29, hotels: 12 } }))

    expect(page).toContain('monopoly-bank')
    expect(page).toContain('monopoly-bank-houses">29<')
    expect(page).toContain('monopoly-bank-hotels">12<')
  })

  it('omits the bank block when the view carries no bank', () => {
    const page = panelMarkup(view({ bank: null }))

    expect(page).not.toContain('monopoly-bank')
    expect(page).not.toContain('>Banco<')
  })

  it('groups the own properties by colour with their printed data', () => {
    const seated = view({
      players: [
        player({ seat: 'seat-0', properties: [1, 3] }),
        player({ seat: 'seat-1' }),
      ],
    })
    const page = panelMarkup(seated)

    expect(page).toMatch(/monopoly-property-group-title[^>]*>Marrón</)
    expect(page).toContain('Avenida Mediterráneo')
    expect(page).toContain('Avenida Báltica')
    expect(page).toContain('Rentas impresas')
  })

  it('marks every property group with the hook the wallet paints from', () => {
    const seated = view({
      players: [
        player({ seat: 'seat-0', properties: [1, 5, 12, 39] }),
        player({ seat: 'seat-1' }),
      ],
    })
    const groups = elementsWithClass(seated, 'monopoly-property-group')
    const hookOf = (element: ReactElement) => {
      const props = element.props as { 'data-group'?: string; 'data-kind'?: string }
      return props['data-group'] ?? props['data-kind']
    }

    // In board order: one brown street, a railroad, a utility and a dark blue
    // street, so the four shapes a wallet card can take are all pinned.
    expect(groups.map(hookOf)).toEqual(['brown', 'railroad', 'utility', 'dark_blue'])
  })

  it('gives a street group the colour the board gives its spaces', () => {
    const colours = [
      'brown',
      'light_blue',
      'pink',
      'orange',
      'red',
      'yellow',
      'green',
      'dark_blue',
    ] as const

    for (const colour of colours) {
      const street = BOARD.find((space) => space.group === colour)
      expect(street).toBeDefined()
      const seated = view({
        players: [
          player({ seat: 'seat-0', properties: [street!.index] }),
          player({ seat: 'seat-1' }),
        ],
      })

      expect(
        elementsWithClass(seated, 'monopoly-property-group').map(
          (element) => (element.props as { 'data-group'?: string })['data-group'],
        ),
      ).toEqual([colour])
    }
  })

  it('gives a group with no colour its kind and no colour hook', () => {
    const seated = view({
      players: [player({ seat: 'seat-0', properties: [5, 12] }), player({ seat: 'seat-1' })],
    })
    const groups = elementsWithClass(seated, 'monopoly-property-group')
    const page = panelMarkup(seated)

    expect(
      groups.map((element) => (element.props as { 'data-kind'?: string })['data-kind']),
    ).toEqual(['railroad', 'utility'])
    // Exactly one of the two hooks is set, so one rule in the stylesheet can
    // never match a group twice and a group can never wear two colours.
    for (const group of groups) {
      expect((group.props as { 'data-group'?: string })['data-group']).toBeUndefined()
    }
    expect(page).toContain('data-kind="railroad"')
    expect(page).toContain('data-kind="utility"')
    expect(page).not.toContain('data-group="railroad"')
  })

  it('shows the own capital as the money alone, with its label kept for screen readers', () => {
    const seated = view()
    const page = panelMarkup(seated, { activeView: 'cartera' })
    const clipped = elementsWithClass(seated, 'monopoly-visually-hidden', {
      activeView: 'cartera',
    })

    expect(clipped.map(textOf)).toEqual(['Capital'])
    expect(page).toContain('monopoly-own-cash')
  })

  it('does not repeat the own position in the wallet', () => {
    const page = panelMarkup(view(), { activeView: 'cartera' })

    // The space name cannot be asserted against: the board pane prints every
    // name too. The hook and the label are what say the fact was dropped.
    expect(page).not.toContain('monopoly-own-position')
    expect(page).not.toContain('>Posición<')
  })

  it('stays silent about jail while the seat is free, and reports it when it is not', () => {
    const jailed = view({
      players: [
        player({ seat: 'seat-0', in_jail: true, jail_turns: 2 }),
        player({ seat: 'seat-1' }),
      ],
    })

    expect(elementsWithClass(view(), 'monopoly-own-jail', { activeView: 'cartera' })).toHaveLength(
      0,
    )
    expect(panelMarkup(view(), { activeView: 'cartera' })).not.toContain('Sin restricciones')
    expect(
      elementsWithClass(jailed, 'monopoly-own-jail', { activeView: 'cartera' }).map(textOf),
    ).toEqual(['En la cárcel (2 turnos)'])
  })

  it('lists the jail cards only while the seat holds one', () => {
    const holding = view({
      players: [player({ seat: 'seat-0', jail_cards: 1 }), player({ seat: 'seat-1' })],
    })

    expect(
      elementsWithClass(view(), 'monopoly-own-jail-cards', { activeView: 'cartera' }),
    ).toHaveLength(0)
    expect(panelMarkup(holding, { activeView: 'cartera' })).toContain(
      'monopoly-own-jail-cards">1<',
    )
  })

  it('drops the printed-data disclaimer and keeps every rent line qualified', () => {
    const seated = view({
      players: [
        player({ seat: 'seat-0', properties: [1, 3] }),
        player({ seat: 'seat-1' }),
      ],
    })
    const page = panelMarkup(seated, { activeView: 'cartera' })

    expect(page).not.toContain('Datos impresos de la escritura')
    expect(page).not.toContain('monopoly-reference-note')
    expect(page).toContain('Rentas impresas')
  })

  it('keeps the colour group name for screen readers alone', () => {
    const seated = view({
      players: [
        player({ seat: 'seat-0', properties: [1, 3] }),
        player({ seat: 'seat-1' }),
      ],
    })
    const titles = elementsWithClass(seated, 'monopoly-property-group-title', {
      activeView: 'cartera',
    })

    expect(titles).toHaveLength(1)
    expect(classesOf(titles[0])).toContain('monopoly-visually-hidden')
    expect(textOf(titles[0])).toBe('Marrón')
  })

  it('lists every seat with its roster name and the own-seat suffix', () => {
    const page = panelMarkup(view())

    expect(page).toContain('monopoly-player-name">Ana (tú)<')
    expect(page).toContain('monopoly-player-name">Beto<')
  })

  it('carries the seat tone in the players list, which is the board\'s colour key', () => {
    // A tone nobody can resolve identifies nobody: the list of seats is the
    // legend of the board, and it paints the same tone the owned spaces paint.
    const page = panelMarkup(view(), { activeView: 'mesa' })

    expect(page).toContain(`monopoly-player-tone" style="background:${SEAT_TONES[0]}"`)
    expect(page).toContain(`monopoly-player-tone" style="background:${SEAT_TONES[1]}"`)
    expect(page.match(/monopoly-player-tone/g)).toHaveLength(2)
  })

  it('says the viewer is a spectator when the view carries no seat', () => {
    const page = panelMarkup(view({ you: undefined }))

    expect(page).toContain('Estás como espectador.')
    expect(page).not.toContain('monopoly-own-cash')
  })

  it('shows the winner line for a normal finish and nothing for an abandonment', () => {
    const won = view({ finished: true, winner: 'seat-1' })
    const abandoned = view({ finished: true, winner: 'seat-1', ended_by_abandon: true })

    expect(panelMarkup(won)).toContain('Ha ganado Beto.')
    expect(panelMarkup(abandoned)).not.toContain('Ha ganado Beto.')
  })

  it('renders the layout through its stateful wrapper', () => {
    const page = renderToStaticMarkup(
      <MonopolyPanel
        match={matchFor(view())}
        busy={false}
        onAction={() => {}}
        onPick={() => {}}
      />,
    )

    expect(page).toContain('monopoly-board')
    expect(page).toContain('Tu situación')
  })
})

describe('the drawn card dialog', () => {
  const ACCEPT = 'Aceptá la carta.'
  const CARD = {
    kind: 'card' as const,
    deck: 'chance',
    id: 'chance-13',
    title: 'Multa por exceso de velocidad: $15.',
  }
  const confirm = {
    name: 'confirm_card',
    prompt: ACCEPT,
    options: [] as string[],
    freeform: false,
  }

  function cardView(overrides: Partial<MonopolyView> = {}): MonopolyView {
    return view({
      phase: 'awaiting_decision',
      pending: CARD,
      last_card: { deck: CARD.deck, id: CARD.id, title: CARD.title },
      actions: [confirm, { name: 'propose', prompt: 'Proponé', options: [], freeform: true }],
      ...overrides,
    })
  }

  it('shows the card and the accept the server offered', () => {
    const onAction = vi.fn()
    const rawView = cardView()

    const dialogs = elementsWithClass(rawView, 'monopoly-modal-card', { onAction })

    expect(dialogs).toHaveLength(1)
    const dialog = dialogs[0].props as {
      role?: string
      'aria-modal'?: string | boolean
      'aria-labelledby'?: string
      'aria-describedby'?: string
    }
    expect(dialog.role).toBe('dialog')
    // React renders the boolean ARIA flag as its string form in the markup.
    expect(dialog['aria-modal']).toBe('true')
    expect(dialog['aria-labelledby']).toBe('monopoly-card-deck')
    expect(dialog['aria-describedby']).toBe('monopoly-card-copy')

    const body = panelMarkup(rawView, { onAction })
    expect(body).toContain('Suerte')
    expect(body).toContain(CARD.title)

    const accept = actionButtons(rawView, { onAction }).filter(
      (button) => textOf(button) === ACCEPT,
    )
    expect(accept).toHaveLength(1)
    ;(accept[0].props as { onClick: () => void }).onClick()
    expect(onAction).toHaveBeenCalledWith('confirm_card', null)
  })

  it('keeps the accept out of the persistent action strip', () => {
    const rawView = cardView()

    const strip = elementsWithClass(rawView, 'monopoly-actions', {})
    const stripButtons = hostElements(strip).filter((element) => element.type === 'button')

    expect(stripButtons.map(textOf)).toEqual([])
  })

  it('disables the accept while the submission is in flight', () => {
    const rawView = cardView()

    const accept = actionButtons(rawView, { busy: true })[0]

    expect((accept.props as { disabled?: boolean }).disabled).toBe(true)
  })

  it('stays shut for a seat the server did not ask', () => {
    // Another seat's view carries no confirm action, so the same card pending
    // is not that screen's to answer.
    const rawView = cardView({
      you: 'seat-1',
      actions: [{ name: 'propose', prompt: 'Proponé', options: [], freeform: true }],
    })

    expect(elementsWithClass(rawView, 'monopoly-modal-card')).toHaveLength(0)
  })

  it('stays shut with no card pending', () => {
    const rawView = view({ actions: [confirm] })

    expect(elementsWithClass(rawView, 'monopoly-modal-card')).toHaveLength(0)  })
})

describe('the viewer\'s own seat colour', () => {
  const panes = ['tablero', 'cartera', 'mesa'] as const

  /**
   * The persistent identity chip, as the browser would paint it: a chip inside
   * a closed pane would be found in the markup and still be invisible, which is
   * exactly the failure this block exists to catch.
   */
  function paintedChips(rawView: MonopolyView, options: LayoutOptions = {}): ReactElement[] {
    return visibleElements(MonopolyPanelLayout(layoutProps(rawView, options))).filter(
      (element) => classesOf(element).includes('monopoly-seat-identity'),
    )
  }

  it('shows the viewer\'s own piece in the chip, not the initial of the name', () => {
    // The chip is the one place the player reads their own identity from, and
    // the piece they chose is that identity. The initial stays on the board and
    // in the players list; the chip swaps it for the silhouette on the token.
    const ana = paintedChips(view())[0]
    const markup = renderToStaticMarkup(ana)

    expect(markup).toMatch(/<svg[^>]*class="monopoly-marker"/)
    expect(markup).toContain(`d="${inkPath('sombrero')}"`)
    expect(markup).not.toMatch(/monopoly-seat-identity-swatch[^>]*>A<\/span>/)
    expect(markup).toMatch(/monopoly-seat-identity-name[^>]*>Ana<\/span>/)

    const beto = renderToStaticMarkup(paintedChips(view({ you: 'seat-1' }))[0])
    expect(beto).toContain(`d="${inkPath('perro')}"`)
  })

  it('keeps the viewer\'s tone, marker and name on screen whichever view is open', () => {
    // The board, the wallet and the table each print a different set of facts,
    // and the players list -- the only other place a seat's tone is spelled out
    // as a legend -- lives in one view of three. Changing view is exactly when
    // the reference is lost, so the seat's own colour gets one place no view
    // can hide: outside every pane, beside the tabs.
    for (const activeView of panes) {
      const chips = paintedChips(view(), { activeView })

      expect(chips, `no identity chip with ${activeView} open`).toHaveLength(1)
      const markup = renderToStaticMarkup(chips[0])

      // The chip prints the colour, the seat and nothing else: a printed label
      // over the swatch is what made the panel read as a data sheet, the same
      // reason the wallet dropped the word "Capital" over its number.
      expect(markup).not.toContain('Tu color')
      expect(markup).toContain(`border-color:${SEAT_TONES[0]}`)
      expect(markup).toMatch(/<svg[^>]*class="monopoly-marker"/)
      expect(markup).toMatch(/monopoly-seat-identity-name[^>]*>Ana<\/span>/)
    }
  })

  it('keeps the marker and drops only the tone for a seat the roster cannot name', () => {
    // The tone is presentation keyed on the roster index, so a seat the roster
    // does not name keeps its place -- name and piece -- and loses only the
    // colour, exactly as the board's owner badge does. With no marker on the
    // roster the piece is the neutral counter.
    const rawView = view()
    const unnamed = { ...matchFor(rawView), roster: [] }
    const page = renderToStaticMarkup(
      <MonopolyPanelLayout {...layoutProps(rawView)} match={unnamed} />,
    )

    expect(page).toContain('monopoly-seat-identity-swatch')
    expect(page).not.toContain('monopoly-seat-identity-swatch" style=')
    expect(page).toMatch(/<svg[^>]*class="monopoly-marker"/)
    expect(page).toContain(`d="${inkPath('ficha')}"`)
    expect(page).not.toMatch(/monopoly-seat-identity-swatch[^>]*>J<\/span>/)
    expect(page).toContain('Jugador')
  })

  it('claims no colour and no piece for a spectator, who has no seat', () => {
    const page = panelMarkup(view({ you: undefined }))

    expect(paintedChips(view({ you: undefined }))).toHaveLength(1)
    expect(page).toContain('monopoly-seat-identity')
    expect(page).toContain('Espectador')
    expect(page).not.toContain('monopoly-seat-identity-swatch')
    expect(page).not.toContain('monopoly-marker')
  })
})

describe('the monopoly negotiation panel', () => {
  const proposeAction: MonopolyAction = {
    name: 'propose',
    prompt: 'Proponé un trato.',
    options: [],
    freeform: true,
  }
  const offer = {
    id: '1',
    proposer: 'seat-0',
    receiver: 'seat-1',
    give: { properties: [1], cash: 100 },
    want: { properties: [5], cash: 0 },
    valid: true,
  }

  it('skips a freeform action in the generic renderer and keeps the others', () => {
    const actions: MonopolyAction[] = [
      proposeAction,
      { name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false },
    ]

    const buttons = actionButtons(view({ actions }))

    expect(buttons).toHaveLength(1)
    expect(textOf(buttons[0])).toBe('Tirá los dados')
    expect(panelMarkup(view({ actions }))).not.toContain('Proponé un trato.')
  })

  it('shows the negotiation block only when the server offers propose', () => {
    expect(panelMarkup(view())).not.toContain('monopoly-trade')
    expect(panelMarkup(view({ actions: [proposeAction] }))).toContain('monopoly-trade')
  })

  it('offers the other solvent seats as receivers and never the eliminated ones', () => {
    const players = [
      player({ seat: 'seat-0' }),
      player({ seat: 'seat-1' }),
      player({ seat: 'seat-2', eliminated: true }),
    ]
    const page = panelMarkup(view({ actions: [proposeAction], players }), {
      trade: tradeDraft({ receiver: 'seat-1' }),
    })

    expect(page).toContain('monopoly-trade-receiver')
    expect(page).toContain('value="seat-1"')
    expect(page).not.toContain('value="seat-0"')
    expect(page).not.toContain('value="seat-2"')
  })

  it('marks the own properties to give and the chosen receiver properties to ask for', () => {
    const players = [
      player({ seat: 'seat-0', properties: [1, 3] }),
      player({ seat: 'seat-1', properties: [5, 6] }),
    ]
    const raw = view({ actions: [proposeAction], players })
    const trade = tradeDraft({ receiver: 'seat-1', give: [3], want: [5] })

    const give = elementsWithClass(raw, 'monopoly-trade-give-property', { trade })
    const want = elementsWithClass(raw, 'monopoly-trade-want-property', { trade })

    expect(give.map((element) => (element.props as { value?: number }).value)).toEqual([1, 3])
    expect(want.map((element) => (element.props as { value?: number }).value)).toEqual([5, 6])
    expect((give[0].props as { checked?: boolean }).checked).toBe(false)
    expect((give[1].props as { checked?: boolean }).checked).toBe(true)
    expect((want[0].props as { checked?: boolean }).checked).toBe(true)
    expect((want[1].props as { checked?: boolean }).checked).toBe(false)
  })

  it('bounds each cash amount by the cash the view shows', () => {
    const players = [
      player({ seat: 'seat-0', cash: 1500 }),
      player({ seat: 'seat-1', cash: 1200 }),
    ]
    const raw = view({ actions: [proposeAction], players })
    const trade = tradeDraft({ receiver: 'seat-1' })

    const giveCash = elementsWithClass(raw, 'monopoly-trade-give-cash', { trade })
    const wantCash = elementsWithClass(raw, 'monopoly-trade-want-cash', { trade })

    expect((giveCash[0].props as { max?: number }).max).toBe(1500)
    expect((wantCash[0].props as { max?: number }).max).toBe(1200)
  })

  it('composes the trade grammar and submits the full offer through onAction', () => {
    const onAction = vi.fn()
    const trade = tradeDraft({
      receiver: 'seat-1',
      give: [3, 1],
      want: [5],
      giveCash: 100,
      wantCash: 0,
    })
    const send = elementsWithClass(
      view({ actions: [proposeAction] }),
      'monopoly-trade-send',
      { onAction, trade },
    )[0]

    ;(send.props as { onClick: () => void }).onClick()

    expect(onAction).toHaveBeenCalledTimes(1)
    expect(onAction).toHaveBeenCalledWith('propose', 'to=seat-1;give=1,3;cash=100|want=5;cash=0')
  })

  it('composes empty property lists and zero amounts', () => {
    const onAction = vi.fn()
    const send = elementsWithClass(
      view({ actions: [proposeAction] }),
      'monopoly-trade-send',
      { onAction, trade: tradeDraft({ receiver: 'seat-1' }) },
    )[0]

    ;(send.props as { onClick: () => void }).onClick()

    expect(onAction).toHaveBeenCalledWith('propose', 'to=seat-1;give=;cash=0|want=;cash=0')
  })

  it('keeps the send button disabled until a receiver is picked', () => {
    const send = elementsWithClass(view({ actions: [proposeAction] }), 'monopoly-trade-send')[
      0
    ]

    expect((send.props as { disabled?: boolean }).disabled).toBe(true)
  })

  it('clears the asked properties when the receiver changes', () => {
    const onTradeChange = vi.fn()
    const trade = tradeDraft({ receiver: 'seat-1', want: [5] })
    const select = elementsWithClass(view({ actions: [proposeAction] }), 'monopoly-trade-receiver', {
      trade,
      onTradeChange,
    })[0]

    ;(select.props as { onChange: (event: { target: { value: string } }) => void }).onChange({
      target: { value: 'seat-2' },
    })

    expect(onTradeChange).toHaveBeenCalledWith({ ...trade, receiver: 'seat-2', want: [] })
  })

  it('lists the open offers with their terms, sides and validity', () => {
    const page = panelMarkup(view({ offers: [offer] }))

    expect(page).toContain('monopoly-offer-list')
    expect(page).toContain('data-valid="true"')
    expect(page).toContain('Ana entrega Avenida Mediterráneo y $100.')
    expect(page).toContain('Ana pide Ferrocarril Reading y $0.')
  })

  it('marks a stale offer as no longer acceptable', () => {
    const page = panelMarkup(view({ offers: [{ ...offer, valid: false }] }))

    expect(page).toContain('data-valid="false"')
    expect(page).toContain('Ya no es aceptable.')
  })

  it('offers accept and reject to the receiver and withdraw to the proposer', () => {
    const actions: MonopolyAction[] = [
      proposeAction,
      { name: 'accept', prompt: 'Aceptá', options: ['1'], freeform: false },
      { name: 'reject', prompt: 'Rechazá', options: ['1'], freeform: false },
      { name: 'withdraw', prompt: 'Retirá', options: ['1'], freeform: false },
    ]

    const asReceiver = panelMarkup(view({ you: 'seat-1', offers: [offer], actions }))
    expect(asReceiver).toContain('monopoly-offer-accept')
    expect(asReceiver).toContain('monopoly-offer-reject')
    expect(asReceiver).not.toContain('monopoly-offer-withdraw')

    const asProposer = panelMarkup(view({ you: 'seat-0', offers: [offer], actions }))
    expect(asProposer).toContain('monopoly-offer-withdraw')
    expect(asProposer).not.toContain('monopoly-offer-accept')
    expect(asProposer).not.toContain('monopoly-offer-reject')

    const asSpectator = panelMarkup(view({ you: undefined, offers: [offer], actions }))
    expect(asSpectator).toContain('monopoly-offer-list')
    expect(asSpectator).not.toContain('monopoly-offer-response')
  })

  it('renders the response actions only in the offer list, never generically', () => {
    const actions: MonopolyAction[] = [
      proposeAction,
      { name: 'accept', prompt: 'Aceptá', options: ['1'], freeform: false },
      { name: 'reject', prompt: 'Rechazá', options: ['1'], freeform: false },
    ]

    expect(actionButtons(view({ you: 'seat-1', offers: [offer], actions }))).toHaveLength(0)
  })

  it('withholds accept from a stale offer even if the server still lists it', () => {
    const actions: MonopolyAction[] = [
      { name: 'accept', prompt: 'Aceptá', options: ['1'], freeform: false },
      { name: 'reject', prompt: 'Rechazá', options: ['1'], freeform: false },
    ]
    const page = panelMarkup(
      view({ you: 'seat-1', offers: [{ ...offer, valid: false }], actions }),
    )

    expect(page).not.toContain('monopoly-offer-accept')
    expect(page).toContain('monopoly-offer-reject')
  })

  it('draws no response button the server did not offer', () => {
    const page = panelMarkup(view({ you: 'seat-1', offers: [offer], actions: [] }))

    expect(page).toContain('monopoly-offer-list')
    expect(page).not.toContain('monopoly-offer-response')
  })

  it('submits the offer id when a response button is pressed', () => {
    const onAction = vi.fn()
    const actions: MonopolyAction[] = [
      { name: 'accept', prompt: 'Aceptá', options: ['1'], freeform: false },
      { name: 'reject', prompt: 'Rechazá', options: ['1'], freeform: false },
      { name: 'withdraw', prompt: 'Retirá', options: ['1'], freeform: false },
    ]
    const raw = view({ you: 'seat-0', offers: [offer], actions })
    const withdraw = elementsWithClass(raw, 'monopoly-offer-withdraw', { onAction })[0]

    ;(withdraw.props as { onClick: () => void }).onClick()

    expect(onAction).toHaveBeenCalledWith('withdraw', '1')
  })
})

/**
 * The view switcher (S1/S2 of ``monopoly-view-switcher.md``).
 *
 * These tests cover the pure layout, which is the whole shell: the wrapper adds
 * nothing but the ``useState`` that holds the pane. They pin the tab list, the
 * one-pane-at-a-time rule, the ARIA wiring and what a keyboard press submits.
 */
describe('the monopoly view switcher', () => {
  const panes = ['tablero', 'cartera', 'mesa'] as const

  function paneOfTab(tab: ReactElement): string {
    return (tab.props as { 'data-pane': string })['data-pane']
  }

  function tabs(options: LayoutOptions = {}): ReactElement[] {
    return elementsWithRole(view(), 'tab', options)
  }

  function panels(options: LayoutOptions = {}): ReactElement[] {
    return elementsWithRole(view(), 'tabpanel', options)
  }

  it('draws the three views as the tabs of one tab list', () => {
    const page = panelMarkup(view())
    const tabLists = elementsWithRole(view(), 'tablist')

    expect(tabLists).toHaveLength(1)
    expect(tabs().map(paneOfTab)).toEqual([...panes])
    expect(page).toContain('monopoly-tab-label">Tablero<')
    expect(page).toContain('monopoly-tab-label">Cartera<')
    expect(page).toContain('monopoly-tab-label">Mesa<')
  })

  it('marks exactly the open view as the selected tab', () => {
    const selected = (activeView: MonopolyPane) =>
      tabs({ activeView }).filter(
        (tab) => (tab.props as { 'aria-selected'?: boolean })['aria-selected'] === true,
      )

    for (const pane of panes) {
      const marked = selected(pane)
      expect(marked).toHaveLength(1)
      expect(paneOfTab(marked[0])).toBe(pane)
    }
  })

  it('leaves exactly the open view reachable with the Tab key', () => {
    const reachable = (activeView: MonopolyPane) =>
      tabs({ activeView })
        .filter((tab) => (tab.props as { tabIndex?: number }).tabIndex === 0)
        .map(paneOfTab)

    for (const pane of panes) {
      expect(reachable(pane)).toEqual([pane])
      expect(tabs({ activeView: pane })).toHaveLength(3)
    }
  })

  it('shows only the open view and keeps the other two out of the way', () => {
    for (const pane of panes) {
      const open = panels({ activeView: pane }).filter(
        (panel) => (panel.props as { hidden?: boolean }).hidden !== true,
      )

      expect(open).toHaveLength(1)
      expect((open[0].props as { id: string }).id).toBe(`monopoly-pane-${pane}`)
      expect(panels({ activeView: pane })).toHaveLength(3)
    }
  })

  it('wires every tab to the panel it opens', () => {
    const page = panelMarkup(view({ you: undefined }), { activeView: 'mesa' })

    for (const pane of panes) {
      const tab = tabs().find((element) => paneOfTab(element) === pane)
      const panel = panels().find(
        (element) => (element.props as { id?: string }).id === `monopoly-pane-${pane}`,
      )

      expect(tab).toBeDefined()
      expect(panel).toBeDefined()
      expect((tab!.props as { id: string }).id).toBe(`monopoly-tab-${pane}`)
      expect((tab!.props as { 'aria-controls': string })['aria-controls']).toBe(
        `monopoly-pane-${pane}`,
      )
      expect((panel!.props as { 'aria-labelledby': string })['aria-labelledby']).toBe(
        `monopoly-tab-${pane}`,
      )
    }

    expect(page).toContain('role="tablist"')
    expect(page).toContain('aria-label="Vistas de la partida"')
  })

  it('submits the view the player picks', () => {
    const onViewChange = vi.fn()
    const mesa = tabs({ onViewChange }).find((tab) => paneOfTab(tab) === 'mesa')

    ;(mesa!.props as { onClick: () => void }).onClick()

    expect(onViewChange).toHaveBeenCalledWith('mesa')
  })

  it('moves between the views with the arrow, home and end keys', () => {
    const onViewChange = vi.fn()
    const preventDefault = vi.fn()
    const tabList = elementsWithRole(view(), 'tablist', {
      activeView: 'cartera',
      onViewChange,
    })[0]
    const press = (key: string) =>
      (
        tabList.props as {
          onKeyDown: (event: { key: string; preventDefault: () => void }) => void
        }
      ).onKeyDown({ key, preventDefault })

    // The four keys move relative to the open view, and the two arrow keys wrap
    // around the ends so the last view never dead-ends.
    press('ArrowRight')
    expect(onViewChange).toHaveBeenLastCalledWith('mesa')
    press('ArrowLeft')
    expect(onViewChange).toHaveBeenLastCalledWith('tablero')
    press('Home')
    expect(onViewChange).toHaveBeenLastCalledWith('tablero')
    press('End')
    expect(onViewChange).toHaveBeenLastCalledWith('mesa')
    expect(preventDefault).toHaveBeenCalledTimes(4)

    press('Enter')
    expect(onViewChange).toHaveBeenCalledTimes(4)
    expect(preventDefault).toHaveBeenCalledTimes(4)
  })

  it('opens on the board view when the match mounts', () => {
    const page = panelMarkup(view())
    const open = panels().filter(
      (panel) => (panel.props as { hidden?: boolean }).hidden !== true,
    )

    expect(open).toHaveLength(1)
    expect((open[0].props as { id: string }).id).toBe('monopoly-pane-tablero')
    expect(page).toContain('id="monopoly-pane-tablero"')
  })

  it('keeps the offered actions reachable from every view', () => {
    const actions: MonopolyAction[] = [
      { name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false },
      { name: 'end_turn', prompt: 'Terminá el turno', options: [], freeform: false },
    ]

    for (const pane of panes) {
      const reachable = visibleElements(
        MonopolyPanelLayout(layoutProps(view({ actions }), { activeView: pane })),
      ).filter((element) => classesOf(element).includes('monopoly-action'))

      expect(reachable.map(textOf)).toEqual(['Tirá los dados', 'Terminá el turno'])
    }
  })

  it('keeps the open debt beside the actions in every view', () => {
    const raising = view({
      phase: 'raising_cash',
      debt: { seat: 'seat-0', creditor: null, amount: 50 },
      actions: [{ name: 'pay_debt', prompt: 'Pagá la deuda', options: [], freeform: false }],
    })

    for (const pane of panes) {
      const classes = visibleElements(
        MonopolyPanelLayout(layoutProps(raising, { activeView: pane })),
      ).map(classesOf)
      const debt = classes.findIndex((names) => names.includes('monopoly-debt'))
      const actions = classes.findIndex((names) => names.includes('monopoly-actions-block'))

      expect(debt).toBeGreaterThan(-1)
      expect(actions).toBeGreaterThan(-1)
      expect(debt).toBeLessThan(actions)
    }
  })

  it('counts the open offers on the table tab', () => {
    const offer = (id: string): MonopolyOffer => ({
      id,
      proposer: 'seat-1',
      receiver: 'seat-0',
      give: { properties: [], cash: 100 },
      want: { properties: [], cash: 0 },
      valid: true,
    })
    const badges = (ids: string[]) => {
      const rendered = elementsWithRole(view({ offers: ids.map(offer) }), 'tab')
      const mesa = rendered.find((tab) => paneOfTab(tab) === 'mesa')
      return hostElements(mesa as ReactNode).filter((element) =>
        classesOf(element).includes('monopoly-tab-badge'),
      )
    }
    // The count is a number, so ``textOf`` (which only reads string children)
    // would read it as empty.
    const badgeText = (element: ReactElement) =>
      String((element.props as { children?: ReactNode }).children)

    expect(badges([])).toEqual([])
    expect(badges(['1']).map(badgeText)).toEqual(['1'])
    expect(badges(['1', '2']).map(badgeText)).toEqual(['2'])
    // The count is decoration: the tab itself carries the same fact in its
    // accessible name, so a screen reader never reads a bare number.
    expect(
      (badges(['1', '2'])[0].props as { 'aria-hidden'?: string })['aria-hidden'],
    ).toBe('true')
  })

  it('names the table tab with the offers waiting in it', () => {
    const offer = (id: string): MonopolyOffer => ({
      id,
      proposer: 'seat-1',
      receiver: 'seat-0',
      give: { properties: [], cash: 100 },
      want: { properties: [], cash: 0 },
      valid: true,
    })
    const label = (rawView: MonopolyView) =>
      (
        elementsWithRole(rawView, 'tab').find((tab) => paneOfTab(tab) === 'mesa')!
          .props as { 'aria-label'?: string }
      )['aria-label']

    expect(label(view({ offers: [] }))).toBeUndefined()
    expect(label(view({ offers: [offer('1')] }))).toBe('Mesa (1 oferta abierta)')
    expect(label(view({ offers: [offer('1'), offer('2')] }))).toBe(
      'Mesa (2 ofertas abiertas)',
    )
  })

  it('counts on the wallet tab the actions waiting on the seat own properties', () => {
    const seated = view({
      players: [player({ seat: 'seat-0', properties: [1, 5] }), player({ seat: 'seat-1' })],
      actions: [{ name: 'mortgage', prompt: 'Hipotecá', options: ['1', '5'], freeform: false }],
    })
    const carteraTab = (rawView: MonopolyView) =>
      elementsWithRole(rawView, 'tab').find((tab) => paneOfTab(tab) === 'cartera')
    const waiting = (rawView: MonopolyView) =>
      (carteraTab(rawView)!.props as { 'aria-label'?: string })['aria-label']

    expect(waiting(view())).toBeUndefined()
    expect(waiting(seated)).toBe('Cartera (2 acciones sobre tus propiedades)')

    const badge = hostElements(carteraTab(seated) as ReactNode).find((element) =>
      classesOf(element).includes('monopoly-tab-badge'),
    )
    expect(String((badge!.props as { children?: ReactNode }).children)).toBe('2')
  })
})

/**
 * The 3D table in the board tab (S6, S7, S9 of ``monopoly-3d-table.md``).
 *
 * The scene itself cannot be rendered here -- it mounts a canvas and this harness
 * has no DOM -- so what is pinned is the contract around it: where the injected
 * scene is placed, that the middle of the table rides over it, that the flat
 * board survives as the accessible mirror, and that focusing a mirror space
 * selects it.
 */
describe('the monopoly 3d table', () => {
  it('places the injected scene with the table over it and the board behind it', () => {
    const rawView = view()
    const options = { boardScene: <span data-testid="scene">escena</span> }
    const scene = elementsWithClass(rawView, 'monopoly-scene', options)

    expect(scene).toHaveLength(1)
    const inside = hostElements(scene[0])
    expect(inside.some((element) => (element.props as { children?: ReactNode }).children === 'escena')).toBe(true)

    // The strip under the rendered board is gone too: nothing HTML rides over the
    // canvas any more, and its facts moved to the accessible mirror (S2, S3 of
    // monopoly-full-3d).
    expect(elementsWithClass(rawView, 'monopoly-scene-strip', options)).toHaveLength(0)
    // And the old card over the middle is gone: it sat in the middle of the
    // frame, which stopped being the middle of the board when the table could
    // rest at any angle (X7).
    expect(elementsWithClass(rawView, 'monopoly-scene-centre', options)).toHaveLength(0)

    // The spectator keeps the flat board clipped in the accessible mirror, with
    // its middle empty: it is what a screen reader reads there, and the canvas
    // HUD is what they see. The player with a seat reads the same facts in the
    // visible controls instead (monopoly-html-controls, S3, S7).
    const spectator = view({ you: undefined })
    const mirror = elementsWithClass(spectator, 'monopoly-table-mirror', options)
    expect(mirror).toHaveLength(1)
    const mirrored = hostElements(mirror[0])
    expect(mirrored.some((element) => classesOf(element).includes('monopoly-board'))).toBe(true)
    // X8: the name and the deck counts are painted on the rendered board, so the
    // mirror carries them. The status lines are announced by the mirror too,
    // because the strip that used to say them is gone (monopoly-full-3d, S3).
    expect(mirrored.some((element) => classesOf(element).includes('monopoly-centre-print'))).toBe(true)
    expect(mirrored.some((element) => classesOf(element).includes('monopoly-turn'))).toBe(true)
    // Exactly one board in the tab, and it is the mirror's.
    expect(elementsWithClass(spectator, 'monopoly-board', options)).toHaveLength(1)
    expect(elementsWithClass(rawView, 'monopoly-controls', options)).toHaveLength(1)
  })

  it('moves every fact the strip carried into the visible controls, with no strip left in the panel', () => {
    // monopoly-full-3d (S2, S3): the strip under the board is removed, so the
    // turn, the throw, the drawn card, the open auction and the tapped space must
    // all be announced by the mirror instead. Nothing may be lost to a screen reader.
    const rawView = view({
      last_roll: [3, 4],
      last_card: { deck: 'chance', id: 'ch-1', title: 'Avanza a GO' },
      auction: { space: 1, high_bid: 60, high_bidder: 'seat-1', waiting_for: ['seat-0'] },
    })
    const page = panelMarkup(rawView, { boardScene: <span>escena</span>, selected: 1 })
    expect(page).not.toContain('monopoly-scene-strip')

    const controls = elementsWithClass(rawView, 'monopoly-controls', { boardScene: <span>escena</span>, selected: 1 })
    expect(controls).toHaveLength(1)
    const mirrorPage = renderToStaticMarkup(controls[0])
    expect([
      mirrorPage.includes('monopoly-turn'),
      mirrorPage.includes('Última tirada: 3 y 4'),
      mirrorPage.includes('Suerte: Avanza a GO'),
      mirrorPage.includes('Subasta de Avenida Mediterráneo'),
      mirrorPage.includes('monopoly-detail-name'),
      mirrorPage.includes('Avenida Mediterráneo'),
    ]).toEqual([true, true, true, true, true, true])
  })

  it('names the departure space Salida in the mirrored tapped-space detail, never GO', () => {
    const rawView = view()
    const options = { boardScene: <span>escena</span>, selected: 0 }
    const controls = elementsWithClass(rawView, 'monopoly-controls', options)
    expect(controls).toHaveLength(1)
    const mirrorPage = renderToStaticMarkup(controls[0])

    expect(mirrorPage).toMatch(/monopoly-detail-name[^>]*>Salida</)
    expect(mirrorPage).not.toContain('<p class="monopoly-detail-kind">Salida</p>')
    expect(mirrorPage).not.toContain('>GO<')
  })

  it('names the departure space Salida where each seat stands, never GO', () => {
    // The players list prints each seat's current space; a seat on the start must read as Salida.
    const page = panelMarkup(view())

    expect(page).toMatch(/monopoly-player-position[^>]*>Salida</)
    expect(page).not.toContain('>GO<')
  })

  it('keeps the flat board in the tab when no scene is injected', () => {
    const rawView = view()
    expect(elementsWithClass(rawView, 'monopoly-scene')).toHaveLength(0)
    expect(elementsWithClass(rawView, 'monopoly-table-mirror')).toHaveLength(0)
    expect(elementsWithClass(rawView, 'monopoly-board')).toHaveLength(1)
    expect(elementsWithClass(rawView, 'monopoly-centre-empty')).toHaveLength(0)
  })

  it('selects the space a mirror button takes focus on', () => {
    const onSelect = vi.fn()
    const rawView = view()
    const options = { boardScene: <span>escena</span>, onSelect }
    const go = elementsWithClass(rawView, 'monopoly-space', options).find(
      (element) => (element.props as { 'data-kind'?: string })['data-kind'] === 'go',
    )
    expect(go).toBeDefined()
    ;(go?.props as { onFocus: () => void }).onFocus()
    expect(onSelect.mock.calls).toEqual([[0]])
  })
})


describe('turning the rendered table', () => {
  it('asks for a quarter turn in each direction', () => {
    const onRotate = vi.fn()
    const rawView = view()
    const options = { boardScene: <span>escena</span>, sceneRotation: { angle: 1, onRotate } }
    const button = (name: string) => {
      const found = elementsWithClass(rawView, 'monopoly-viewport-button', options).find(
        (element) => (element.props as { 'aria-label'?: string })['aria-label'] === name,
      )
      if (!found) throw new Error(`no turn control named ${name}`)
      return found
    }
    ;(button('Girar el tablero a la izquierda').props as { onClick: () => void }).onClick()
    ;(button('Girar el tablero a la derecha').props as { onClick: () => void }).onClick()
    expect(onRotate.mock.calls).toEqual([[-1], [1]])
  })

  it('shows no turn controls without a rendered table', () => {
    expect(elementsWithClass(view(), 'monopoly-scene-turns')).toHaveLength(0)
  })
})

describe('the spectator roll history', () => {
  const ROLLS = [
    { seq: 7, seat: 'seat-1', dice: [4, 6], doubles: false },
    { seq: 8, seat: 'seat-0', dice: [5, 5], doubles: true },
  ]

  /** A spectator payload: the server projects no seat, so there is no ``you``. */
  function spectatorView(overrides: Partial<MonopolyView> = {}): MonopolyView {
    const payload = view({ rolls: ROLLS, ...overrides })
    delete payload.you
    return payload
  }

  function visibleClasses(rawView: MonopolyView, className: string, options: LayoutOptions): boolean {
    const tree = MonopolyPanelLayout(layoutProps(rawView, options))
    return visibleElements(tree).some((element) => classesOf(element).includes(className))
  }

  it('reads every throw of the published window, with its seat and total', () => {
    const page = panelMarkup(spectatorView())

    expect(page).toContain('Historial de tiradas')
    expect(page).toContain('Beto')
    expect(page).toContain('4 y 6')
    expect(page).toContain('monopoly-throw-total">10<')
    expect(page).toContain('Ana')
    expect(page).toContain('5 y 5')
    expect(page).toContain('monopoly-throw-total">10<')
  })

  it('draws the history as a table with the three visible columns', () => {
    const page = panelMarkup(spectatorView())
    const head = page.match(/<thead>[\s\S]*?<\/thead>/)?.[0] ?? ''
    const headers = [...head.matchAll(/<th [^>]*scope="col"[^>]*>([^<]*)<\/th>/g)].map((m) => m[1])

    expect(page).toContain('<table aria-label="Tiradas de la partida" class="monopoly-rolls-table">')
    expect(page).not.toContain('monopoly-rolls-list')
    expect(headers).toEqual(['Jugador', 'Dados', 'Total'])
    expect(page).toMatch(/<tbody>[\s\S]*<\/tbody>/)
  })

  it('gives each roll its own tr inside the tbody', () => {
    const page = panelMarkup(spectatorView())
    const body = page.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] ?? ''

    expect(body.match(/<tr class="monopoly-throw"/g)).toHaveLength(2)
    expect(elementsWithClass(spectatorView(), 'monopoly-throw').every((row) => row.type === 'tr')).toBe(true)
  })

  it('does not mark double throws in the history rows', () => {
    const page = panelMarkup(spectatorView())

    expect(elementsWithClass(spectatorView(), 'monopoly-throw')).toHaveLength(2)
    expect(page).not.toContain('monopoly-throw-doubles')
    expect(page).not.toContain('>Dobles<')
  })

  it('omits the doubles cell from every history row', () => {
    const cells = elementsWithClass(spectatorView(), 'monopoly-throw-doubles-cell')

    expect(cells).toHaveLength(0)
  })

  it('keys each row by its own seq, so a sliding window never reuses one', () => {
    const rows = elementsWithClass(spectatorView(), 'monopoly-throw')

    expect(rows.map((row) => row.key)).toEqual(['7', '8'])
  })

  it('says so before the first throw instead of drawing an empty list', () => {
    const page = panelMarkup(spectatorView({ rolls: [] }))

    expect(page).toContain('Todavía no se tiraron los dados.')
    expect(page).not.toContain('monopoly-rolls-table')
    expect(elementsWithClass(spectatorView({ rolls: [] }), 'monopoly-throw')).toHaveLength(0)
  })

  it('keeps the history out of the clipped mirror, so the title is never drawn twice', () => {
    const page = spectatorView()
    const options = { boardScene: <div className="scratch-scene" /> }

    // The mirror carries the flat board only; the history is the one visible copy.
    expect(elementsWithClass(page, 'monopoly-tablero-with-rolls', options)).toHaveLength(0)
    const mirror = hostElements(elementsWithClass(page, 'monopoly-table-mirror', options)[0])
    expect(mirror.some((element) => classesOf(element).includes('monopoly-rolls'))).toBe(false)

    const scene = elementsWithClass(page, 'monopoly-scene', options)
    expect(
      hostElements(scene[0]).some((element) => classesOf(element).includes('scratch-scene')),
    ).toBe(true)
  })

  it('draws no history for a player, who has a seat of their own', () => {
    const page = panelMarkup(view({ rolls: ROLLS }))

    expect(page).not.toContain('Historial de tiradas')
    expect(elementsWithClass(view({ rolls: ROLLS }), 'monopoly-rolls')).toHaveLength(0)
    expect(
      elementsWithClass(view({ rolls: ROLLS }), 'monopoly-tablero-with-rolls', {
        boardScene: <div className="scratch-scene" />,
      }),
    ).toHaveLength(0)
  })

  it('stays inside the board view, which is the only tab that draws it', () => {
    expect(visibleClasses(spectatorView(), 'monopoly-rolls', { activeView: 'tablero' })).toBe(true)
    expect(visibleClasses(spectatorView(), 'monopoly-rolls', { activeView: 'cartera' })).toBe(false)
    expect(visibleClasses(spectatorView(), 'monopoly-rolls', { activeView: 'mesa' })).toBe(false)
  })
})

/**
 * Where the capital lives (S1-S6 of ``monopoly-capital-bar.md``).
 *
 * Two places, and who is looking decides which: a seat reads its own money in
 * the header chip it already had, and only a spectator — who has no seat to
 * print — gets the strip with every seat. The layout stays a pure function of
 * its props, so these tests hand it the values a running count would.
 */
describe('the capital beside the seats', () => {
  const panes = ['tablero', 'cartera', 'mesa'] as const

  /** The text an element prints, through any function components inside it. */
  function textContentOf(node: ReactNode): string {
    if (node === null || node === undefined || typeof node === 'boolean') return ''
    if (typeof node === 'string' || typeof node === 'number') return String(node)
    if (Array.isArray(node)) return node.map(textContentOf).join('')
    if (!isValidElement(node)) return ''
    const component = node.type
    if (typeof component === 'function') {
      return textContentOf((component as (p: unknown) => ReactElement)(node.props))
    }
    return textContentOf((node.props as { children?: ReactNode }).children)
  }

  /**
   * The elements carrying ``className`` that the browser would actually paint
   * with one view open.
   *
   * The walk that skips ``hidden`` subtrees is what tells "the panel renders
   * this somewhere" from "this is on screen while the board is open".
   */
  function paintedWithClass(
    rawView: MonopolyView,
    className: string,
    options: LayoutOptions = {},
  ): ReactElement[] {
    return visibleElements(MonopolyPanelLayout(layoutProps(rawView, options))).filter((element) =>
      classesOf(element).includes(className),
    )
  }

  /**
   * A view whose published amounts are the ends of the counts below.
   *
   * The motion and the view have to agree: the count prints the published amount
   * to a screen reader and the counting one to the eye, so a fixture whose ``to``
   * is not the amount the view carries would test nothing real.
   */
  function raised(own = 1700, other = 1200): MonopolyView {
    return view({
      players: [
        player({ seat: 'seat-0', cash: own }),
        player({ seat: 'seat-1', cash: other, position: 5 }),
      ],
    })
  }

  /** One running count, the way the hook hands it to the layout. */
  function strip(
    shown: Record<string, number>,
    motions: Record<string, CashMotion>,
    announce: string,
  ): CapitalStrip {
    return {
      shown: new Map(Object.entries(shown)),
      motions: new Map(Object.entries(motions)),
      announce,
      sequence: 1,
    }
  }

  it('keeps the viewer\'s own capital in the header chip, in each of the three views', () => {
    for (const activeView of panes) {
      const chips = paintedWithClass(view(), 'monopoly-seat-identity', { activeView })

      expect(chips, `no header chip with ${activeView} open`).toHaveLength(1)
      const markup = renderToStaticMarkup(chips[0])
      expect(markup).not.toContain('Tu color')
      expect(markup).toContain('Ana')
      expect(markup).toContain('$1.500')
      // The tone is never the only cue: the swatch carries the piece too.
      expect(markup).toMatch(/<svg[^>]*class="monopoly-marker"/)
    }
  })

  it('leaves the other seats out of a player\'s header', () => {
    // The other seats' money is still on the table pane; what a player does not
    // get is a permanent comparison in the header.
    expect(paintedWithClass(view(), 'monopoly-capital', {})).toHaveLength(0)
    expect(elementsWithClass(view(), 'monopoly-cash-figure')).toHaveLength(1)
    expect(
      renderToStaticMarkup(paintedWithClass(view(), 'monopoly-seat-identity', {})[0]),
    ).not.toContain('Beto')
  })

  it('gives a spectator every seat, and a header with no amount of its own', () => {
    const raw = view({ you: undefined })
    const rows = elementsWithClass(raw, 'monopoly-capital-seat')
    const markup = renderToStaticMarkup(<>{rows}</>)
    const chip = renderToStaticMarkup(
      paintedWithClass(raw, 'monopoly-seat-identity', {})[0],
    )

    expect(rows).toHaveLength(2)
    expect(markup).toContain('Ana')
    expect(markup).toContain('Beto')
    expect(markup).toContain('$1.500')
    expect(markup).toContain('$1.200')
    expect(markup).not.toContain('(tú)')
    expect(chip).toContain('Espectador')
    expect(chip).not.toContain('$')
  })

  it('counts inside the chip and hides the moving digits from a reader', () => {
    const capital = strip(
      { 'seat-0': 1600 },
      { 'seat-0': { seat: 'seat-0', from: 1500, to: 1700, delta: 200, trend: 'up' } },
      'Ana +$200',
    )
    const raw = raised()
    const chip = paintedWithClass(raw, 'monopoly-seat-identity', { capital })[0]
    const trend = chip.props as { 'data-cash-trend'?: string }
    const figures = elementsWithClass(raw, 'monopoly-cash-figure', { capital })
    const badge = elementsWithClass(raw, 'monopoly-cash-change', { capital })

    expect(trend['data-cash-trend']).toBe('up')
    expect(figures.map(textContentOf)).toEqual(['$1.600'])
    expect((figures[0].props as { 'aria-hidden'?: string })['aria-hidden']).toBe('true')
    expect(elementsWithClass(raw, 'monopoly-visually-hidden', { capital }).map(textContentOf))
      .toContain('$1.700')
    expect(badge.map(textContentOf)).toEqual(['+$200'])
    expect((badge[0].props as { 'aria-hidden'?: string })['aria-hidden']).toBe('true')
  })

  it('counts downwards in a spectator row without leaning on the colour', () => {
    const capital = strip(
      { 'seat-1': 950 },
      { 'seat-1': { seat: 'seat-1', from: 1200, to: 950, delta: -250, trend: 'down' } },
      'Beto −$250',
    )
    const raw = raised(1500, 950)
    const rows = paintedWithClass(raw, 'monopoly-capital-seat', { capital, activeView: 'mesa' })

    expect(rows).toHaveLength(0)
    const spectator = { ...raw, you: undefined }
    const shownRows = paintedWithClass(spectator, 'monopoly-capital-seat', { capital })
    const down = shownRows[1].props as { 'data-cash-trend'?: string }

    expect(down['data-cash-trend']).toBe('down')
    expect(
      elementsWithClass(spectator, 'monopoly-cash-change', { capital }).map(textContentOf),
    ).toEqual(['−$250'])
  })

  it('keeps the row of an eliminated seat for a spectator and says it is out', () => {
    const raw = view({
      you: undefined,
      players: [
        player({ seat: 'seat-0', cash: 0, eliminated: true }),
        player({ seat: 'seat-1', cash: 1200 }),
      ],
    })
    const rows = elementsWithClass(raw, 'monopoly-capital-seat')
    const out = rows[0].props as { 'data-out'?: string }
    const inside = rows[1].props as { 'data-out'?: string }

    expect(rows).toHaveLength(2)
    expect(out['data-out']).toBe('true')
    expect(inside['data-out']).toBeUndefined()
    expect(textContentOf(rows[0])).toContain('$0')
  })

  it('prints the amount the view published when no count is running', () => {
    expect(elementsWithClass(view(), 'monopoly-cash-figure').map(textContentOf)).toEqual(['$1.500'])
    expect(elementsWithClass(view(), 'monopoly-cash-change')).toHaveLength(0)
  })

  it('announces the net change once, politely, and keeps the region when nothing moved', () => {
    const capital = strip(
      { 'seat-0': 1600 },
      { 'seat-0': { seat: 'seat-0', from: 1500, to: 1700, delta: 200, trend: 'up' } },
      'Ana +$200',
    )
    const [live] = elementsWithClass(raised(), 'monopoly-cash-announce', { capital })
    const props = live.props as { role?: string; 'aria-live'?: string }

    expect(props.role).toBe('status')
    expect(props['aria-live']).toBe('polite')
    expect(textContentOf(live)).toBe('Ana +$200')

    // The region is in the markup before anything lands in it, or the first
    // change of the match would be announced to nobody.
    const [quiet] = elementsWithClass(view(), 'monopoly-cash-announce')
    expect(textContentOf(quiet)).toBe('')
  })
})

describe('the chrome host when the scene is present', () => {
  const scene = { boardScene: <span data-testid="scene">escena</span> }

  it('gives the player visible controls and keeps the flat board clipped, never a second board', () => {
    const rawView = view()
    const controls = elementsWithClass(rawView, 'monopoly-controls', scene)
    const mirrors = elementsWithClass(rawView, 'monopoly-table-mirror', scene)

    expect(controls).toHaveLength(1)
    expect(mirrors).toHaveLength(1)
    const hosted = hostElements(controls[0])
    expect(hosted.some((element) => classesOf(element).includes('monopoly-tab'))).toBe(true)
    // The only flat board lives in the clipped mirror; the canvas draws the table.
    expect(hosted.some((element) => classesOf(element).includes('monopoly-board'))).toBe(false)
    const mirrored = hostElements(mirrors[0])
    expect(mirrored.some((element) => classesOf(element).includes('monopoly-board'))).toBe(true)
    expect(mirrored.some((element) => classesOf(element).includes('monopoly-tab'))).toBe(false)
    // And the Tablero pane carries the seat facts the canvas no longer spells out.
    expect(hosted.some((element) => classesOf(element).includes('monopoly-centre-strip'))).toBe(true)
    expect(hosted.some((element) => classesOf(element).includes('monopoly-turn'))).toBe(true)
  })

  it('keeps the spectator on the clipped flat board and the history in the visible controls', () => {
    const rawView = view({ you: undefined })
    const mirror = elementsWithClass(rawView, 'monopoly-table-mirror', scene)

    expect(mirror).toHaveLength(1)
    const mirrored = hostElements(mirror[0])
    expect(mirrored.some((element) => classesOf(element).includes('monopoly-board'))).toBe(true)
    expect(mirrored.some((element) => classesOf(element).includes('monopoly-turn'))).toBe(true)
    expect(elementsWithClass(rawView, 'monopoly-controls', scene)).toHaveLength(1)
  })
})

describe('the trade cash fields when the scene is present', () => {
  const propose: MonopolyAction = {
    name: 'propose',
    prompt: 'Proponé',
    options: [],
    freeform: true,
  }

  it('leaves one pair of number inputs, the visible form ones, bound to the draft', () => {
    const changes: MonopolyTradeDraft[] = []
    const trade: MonopolyTradeDraft = {
      ...tradeDraft(),
      receiver: 'seat-1',
      giveCash: 40,
      wantCash: 15,
    }
    const options = {
      boardScene: <span>escena</span>,
      trade,
      onTradeChange: (next: MonopolyTradeDraft) => changes.push(next),
    }
    const rawView = view({ actions: [propose] })
    const give = elementsWithClass(rawView, 'monopoly-trade-give-cash', options)
    const want = elementsWithClass(rawView, 'monopoly-trade-want-cash', options)

    expect(give).toHaveLength(1)
    expect(want).toHaveLength(1)
    expect(give[0].props).toMatchObject({ type: 'number', value: 40, max: 1500 })
    expect(want[0].props).toMatchObject({ type: 'number', value: 15, max: 1200 })

    ;(give[0].props as { onChange?: (event: { target: { value: string } }) => void })?.onChange?.({
      target: { value: '9999' },
    })
    expect(changes).toEqual([{ ...trade, giveCash: 1500 }])
  })

  it('leaves the inputs out while the server does not offer the trade', () => {
    const options = { boardScene: <span>escena</span> }

    expect(elementsWithClass(view({ actions: [] }), 'monopoly-trade-give-cash', options)).toHaveLength(
      0,
    )
  })
})

describe('the hybrid layout hook', () => {
  const scene = { boardScene: <span data-testid="scene">escena</span> }

  it('marks every scene, the spectator included, so the layout can split board and controls', () => {
    const player = hostElements(MonopolyPanelLayout(layoutProps(view(), scene)))
    expect(player.some((element) => classesOf(element).includes('monopoly-panel-hybrid'))).toBe(true)

    const spectator = hostElements(
      MonopolyPanelLayout(layoutProps(view({ you: undefined }), scene)),
    )
    expect(spectator.some((element) => classesOf(element).includes('monopoly-panel-hybrid'))).toBe(
      true,
    )
  })

  it('marks no split when there is no scene to split', () => {
    const plain = hostElements(MonopolyPanelLayout(layoutProps(view({ you: undefined }), {})))
    expect(plain.some((element) => classesOf(element).includes('monopoly-panel-hybrid'))).toBe(false)
  })
})

function directChildren(node: ReactNode): ReactElement[] {
  if (Array.isArray(node)) return node.flatMap((child) => directChildren(child))
  if (!isValidElement(node)) return []
  if (node.type === Fragment) {
    return directChildren((node.props as { children?: ReactNode }).children)
  }
  return [node]
}

describe('the monopoly 3d table, chrome in the player controls', () => {
  const propose: MonopolyAction = { name: 'propose', prompt: 'Proponé', options: [], freeform: true }
  const accept: MonopolyAction = {
    name: 'confirm_card',
    prompt: 'Aceptá la carta.',
    options: [],
    freeform: false,
  }

  it('keeps the scene, the turns, the clipped mirror and the controls in the scene container', () => {
    const rawView = view()
    const tree = MonopolyPanelLayout(
      layoutProps(rawView, {
        boardScene: <span data-testid="scene">escena</span>,
        sceneRotation: { angle: 0, onRotate: () => {} },
      }),
    )
    const scene = hostElements(tree).find((element) => classesOf(element).includes('monopoly-scene'))
    const children = directChildren((scene?.props as { children?: ReactNode }).children)
    const classes = children.map((element) => classesOf(element).join(' ') || element.type)

    expect(classes).toEqual([
      'span',
      'monopoly-scene-turns',
      'monopoly-table-mirror',
      'monopoly-controls',
    ])
  })

  it('keeps the mirror in the scene container for a spectator', () => {
    const rawView = view({ you: undefined })
    const tree = MonopolyPanelLayout(
      layoutProps(rawView, {
        boardScene: <span data-testid="scene">escena</span>,
        sceneRotation: { angle: 0, onRotate: () => {} },
      }),
    )
    const scene = hostElements(tree).find((element) => classesOf(element).includes('monopoly-scene'))
    const children = directChildren((scene?.props as { children?: ReactNode }).children)
    const classes = children.map((element) => classesOf(element).join(' ') || element.type)

    expect(classes).toEqual([
      'span',
      'monopoly-scene-turns',
      'monopoly-table-mirror',
      'monopoly-controls monopoly-controls-spectator',
    ])
  })

  it('shows a spectator only the history, with no tab, pane, action bar, identity chip or dialog', () => {
    const rawView = view({
      you: undefined,
      rolls: [{ seq: 1, seat: 'seat-1', dice: [2, 3], doubles: false }],
      pending: { kind: 'card', deck: 'chance', id: '13', title: 'Multa por exceso de velocidad: $15.' },
      actions: [{ name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false }],
    })
    const options = { boardScene: <span data-testid="scene">escena</span> }
    const controls = elementsWithClass(rawView, 'monopoly-controls', options)

    expect(controls).toHaveLength(1)
    const inside = hostElements(controls[0]).flatMap((element) => classesOf(element))
    expect(inside).toContain('monopoly-rolls')
    expect(elementsWithClass(rawView, 'monopoly-rolls', options)).toHaveLength(1)
    for (const gone of [
      'monopoly-tabs',
      'monopoly-pane-tablero',
      'monopoly-pane-cartera',
      'monopoly-pane-mesa',
      'monopoly-persistent',
      'monopoly-modal',
      'monopoly-seat-identity',
    ]) {
      expect([gone, elementsWithClass(rawView, gone, options).length]).toEqual([gone, 0])
    }
  })

  it('keeps the winner line visible to a spectator once the match is finished', () => {
    const rawView = view({ you: undefined, finished: true, winner: 'seat-1' })
    const options = { boardScene: <span data-testid="scene">escena</span> }
    const controls = elementsWithClass(rawView, 'monopoly-controls', options)
    const inside = hostElements(controls[0]).flatMap((element) => classesOf(element))

    expect(inside).toContain('monopoly-winner')
    expect(elementsWithClass(rawView, 'monopoly-winner', options)).toHaveLength(1)
  })

  it('keeps the spectator mirror to the flat board, with no history, tab or button inside', () => {
    const rawView = view({ you: undefined, rolls: [{ seq: 1, seat: 'seat-1', dice: [2, 3], doubles: false }] })
    const options = { boardScene: <span data-testid="scene">escena</span> }
    const mirror = elementsWithClass(rawView, 'monopoly-table-mirror', options)

    expect(mirror).toHaveLength(1)
    const inside = hostElements(mirror[0]).flatMap((element) => classesOf(element))
    expect(inside).toContain('monopoly-board')
    for (const gone of ['monopoly-rolls', 'monopoly-tabs', 'monopoly-tab', 'monopoly-persistent', 'monopoly-actions']) {
      expect([gone, inside.includes(gone)]).toEqual([gone, false])
    }
    expect(elementsWithClass(rawView, 'monopoly-board', options)).toHaveLength(1)
  })

  it('keeps the player with a seat on the controls, with the tabs and no history', () => {
    const rawView = view({ rolls: [{ seq: 1, seat: 'seat-1', dice: [2, 3], doubles: false }] })
    const options = { boardScene: <span data-testid="scene">escena</span> }
    const controls = elementsWithClass(rawView, 'monopoly-controls', options)
    const inside = hostElements(controls[0]).flatMap((element) => classesOf(element))

    expect(inside).toContain('monopoly-tabs')
    expect(elementsWithClass(rawView, 'monopoly-rolls', options)).toHaveLength(0)
  })

  it('moves the tabs, the panes, the actions, the trade and the dialog into the visible controls', () => {
    const rawView = view({
      pending: { kind: 'card', deck: 'chance', id: '13', title: 'Multa por exceso de velocidad: $15.' },
      actions: [
        propose,
        accept,
        { name: 'roll', prompt: 'Tirá los dados', options: [], freeform: false },
      ],
    })
    const tree = MonopolyPanelLayout(
      layoutProps(rawView, { boardScene: <span data-testid="scene">escena</span> }),
    )
    const controls = hostElements(tree).find((element) =>
      classesOf(element).includes('monopoly-controls'),
    )
    const inside = hostElements((controls?.props as { children?: ReactNode }).children)
    const classes = inside.flatMap((element) => classesOf(element))

    for (const wanted of [
      'monopoly-tabs',
      'monopoly-pane-tablero',
      'monopoly-pane-cartera',
      'monopoly-pane-mesa',
      'monopoly-persistent',
      'monopoly-trade',
      'monopoly-modal',
    ]) {
      expect([wanted, classes.includes(wanted)]).toEqual([wanted, true])
    }
  })
})

describe('the purchase deed dialog', () => {
  const BUY = 'Comprar'
  const DECLINE = 'No Comprar'
  const buy = { name: 'buy', prompt: BUY, options: [] as string[], freeform: false }
  const decline = { name: 'decline', prompt: DECLINE, options: [] as string[], freeform: false }

  function purchaseView(overrides: Partial<MonopolyView> = {}): MonopolyView {
    return view({
      phase: 'awaiting_decision',
      pending: { kind: 'purchase', space: 39 },
      actions: [buy, decline],
      ...overrides,
    })
  }

  function countOf(markup: string, text: string): number {
    return markup.split(text).length - 1
  }

  it('shows the full deed of the pending street with its two purchase actions', () => {
    const onAction = vi.fn()
    const rawView = purchaseView()

    const decks = elementsWithClass(rawView, 'monopoly-deed', { onAction })
    expect(decks).toHaveLength(1)

    const body = panelMarkup(rawView, { onAction })
    // The kicker, the kind line, the group initials and the group note are gone;
    // the card carries the name, the price, the ladder and the footer.
    expect(body).not.toContain('TÍTULO DE PROPIEDAD')
    expect(body).not.toContain('monopoly-deed-kind')
    expect(body).not.toContain('monopoly-deed-initials')
    expect(body).not.toContain('monopoly-deed-note')
    expect(body).toContain('Boardwalk')
    expect(body).toContain('$400')
    expect(body).toContain('Con HOTEL')
    expect(body).toContain('$2.000')
    expect(body).toContain('Valor hipotecario')

    const buyButtons = actionButtons(rawView, { onAction }).filter((b) => textOf(b) === BUY)
    const declineButtons = actionButtons(rawView, { onAction }).filter(
      (b) => textOf(b) === DECLINE,
    )
    expect(buyButtons).toHaveLength(1)
    expect(declineButtons).toHaveLength(1)
    ;(buyButtons[0].props as { onClick: () => void }).onClick()
    expect(onAction).toHaveBeenLastCalledWith('buy', null)
    ;(declineButtons[0].props as { onClick: () => void }).onClick()
    expect(onAction).toHaveBeenLastCalledWith('decline', null)
  })

  it('is a plain section on the page, not a modal over the actions', () => {
    const rawView = purchaseView()
    expect(elementsWithClass(rawView, 'monopoly-modal', {})).toHaveLength(0)
    expect(elementsWithClass(rawView, 'monopoly-deed-modal', {})).toHaveLength(0)
    const body = panelMarkup(rawView)
    expect(body).not.toContain('aria-modal')
    expect(body).not.toContain('role="dialog"')
    const [deed] = elementsWithClass(rawView, 'monopoly-deed', {})
    expect((deed.type as string)).toBe('section')
    expect((deed.props as { 'aria-labelledby'?: string })['aria-labelledby']).toBe(
      'monopoly-deed-name',
    )
  })

  it('renders the deed above the persistent actions block in document order', () => {
    const endTurn = { name: 'end_turn', prompt: 'Terminar turno', options: [] as string[], freeform: false }
    const body = panelMarkup(purchaseView({ actions: [buy, decline, endTurn] }))
    const deedAt = body.indexOf('class="monopoly-deed"')
    const persistentAt = body.indexOf('class="monopoly-persistent"')
    expect(deedAt).toBeGreaterThan(-1)
    expect(persistentAt).toBeGreaterThan(-1)
    expect(deedAt).toBeLessThan(persistentAt)
  })

  it('marks buy as the primary deed action and decline as the secondary one', () => {
    const rawView = purchaseView()
    const buyButton = actionButtons(rawView).find((b) => textOf(b) === BUY)
    const declineButton = actionButtons(rawView).find((b) => textOf(b) === DECLINE)
    expect(classesOf(buyButton as ReactElement)).toContain('monopoly-deed-action-primary')
    expect(classesOf(buyButton as ReactElement)).not.toContain('monopoly-deed-action-secondary')
    expect(classesOf(declineButton as ReactElement)).toContain('monopoly-deed-action-secondary')
    expect(classesOf(declineButton as ReactElement)).not.toContain('monopoly-deed-action-primary')
  })

  it('prints each purchase action once, under the card and not in the strip', () => {
    const body = panelMarkup(purchaseView())
    expect(countOf(body, `>${BUY}</button>`)).toBe(1)
    expect(countOf(body, `>${DECLINE}</button>`)).toBe(1)
  })

  it('keeps the other actions in the strip while the deed is open', () => {
    const endTurn = { name: 'end_turn', prompt: 'Terminar turno', options: [] as string[], freeform: false }
    const rawView = purchaseView({ actions: [buy, decline, endTurn] })
    const labels = actionButtons(rawView).map(textOf)
    expect(labels.filter((label) => label === 'Terminar turno')).toHaveLength(1)
    expect(labels.filter((label) => label === BUY)).toHaveLength(1)
    expect(labels.filter((label) => label === DECLINE)).toHaveLength(1)
  })

  it('draws a railroad deed the same way', () => {
    const rawView = purchaseView({ pending: { kind: 'purchase', space: 5 } })
    const body = panelMarkup(rawView)
    expect(body).toContain('Ferrocarril Reading')
    expect(body).toContain('4 ferrocarriles')
    expect(elementsWithClass(rawView, 'monopoly-deed', {})).toHaveLength(1)
  })

  it('renders no deed without a pending purchase', () => {
    expect(elementsWithClass(view(), 'monopoly-deed', {})).toHaveLength(0)
    const drawn = view({ pending: { kind: 'income_tax', space: 4 } })
    expect(elementsWithClass(drawn, 'monopoly-deed', {})).toHaveLength(0)
  })

  it('renders no deed for a space somebody already owns', () => {
    const rawView = purchaseView({ owners: { '39': 'seat-1' } })
    expect(elementsWithClass(rawView, 'monopoly-deed', {})).toHaveLength(0)
  })

  it('renders no deed for a space that has no title deed', () => {
    const rawView = purchaseView({ pending: { kind: 'purchase', space: 0 } })
    expect(elementsWithClass(rawView, 'monopoly-deed', {})).toHaveLength(0)
  })

  it('never shows the deed to a spectator', () => {
    const rawView = purchaseView({ you: undefined })
    expect(elementsWithClass(rawView, 'monopoly-deed', {})).toHaveLength(0)
    expect(panelMarkup(rawView)).not.toContain('TÍTULO DE PROPIEDAD')
  })
})

describe('the arrival gate', () => {
  const BUY = 'Comprar'
  const buy = { name: 'buy', prompt: BUY, options: [] as string[], freeform: false }
  const decline = { name: 'decline', prompt: 'No Comprar', options: [] as string[], freeform: false }
  const CARD = {
    kind: 'card' as const,
    deck: 'chance',
    id: 'chance-13',
    title: 'Multa por exceso de velocidad: $15.',
  }
  const confirm = {
    name: 'confirm_card',
    prompt: 'Aceptá la carta.',
    options: [] as string[],
    freeform: false,
  }

  function purchaseView(): MonopolyView {
    return view({
      phase: 'awaiting_decision',
      pending: { kind: 'purchase', space: 39 },
      actions: [buy, decline],
    })
  }

  function cardView(): MonopolyView {
    return view({
      phase: 'awaiting_decision',
      pending: CARD,
      last_card: { deck: CARD.deck, id: CARD.id, title: CARD.title },
      actions: [confirm],
    })
  }

  /** A settled table: the last card is still on the table and an auction is open. */
  function settledView(): MonopolyView {
    return view({
      last_roll: [3, 4],
      last_card: { deck: CARD.deck, id: CARD.id, title: CARD.title },
      auction: { space: 3, high_bid: 70, high_bidder: 'seat-1', waiting_for: ['seat-0'] },
    })
  }

  it('keeps the purchase deed off the page while the arrival is rolling', () => {
    const rawView = purchaseView()

    expect(elementsWithClass(rawView, 'monopoly-deed', { arrival: 'rolling' })).toHaveLength(0)
    expect(elementsWithClass(rawView, 'monopoly-deed', { arrival: 'arrived' })).toHaveLength(1)
  })

  it('keeps the purchase deed off the page while the arrival is moving', () => {
    const rawView = purchaseView()

    expect(elementsWithClass(rawView, 'monopoly-deed', { arrival: 'moving' })).toHaveLength(0)
    expect(elementsWithClass(rawView, 'monopoly-deed', { arrival: 'arrived' })).toHaveLength(1)
  })

  it('keeps the drawn card dialog off the page while the arrival is moving', () => {
    const rawView = cardView()

    expect(elementsWithClass(rawView, 'monopoly-modal-card', { arrival: 'moving' })).toHaveLength(0)
    expect(elementsWithClass(rawView, 'monopoly-modal-card', { arrival: 'arrived' })).toHaveLength(1)
  })

  it('keeps the last-card strip and the auction block off the page while the arrival is moving', () => {
    const rawView = settledView()
    const moving: LayoutOptions = { boardScene: <span>escena</span>, arrival: 'moving' }
    const arrived: LayoutOptions = { boardScene: <span>escena</span>, arrival: 'arrived' }

    expect(elementsWithClass(rawView, 'monopoly-card', moving)).toHaveLength(0)
    expect(elementsWithClass(rawView, 'monopoly-auction', { arrival: 'moving' })).toHaveLength(0)
    expect(elementsWithClass(rawView, 'monopoly-card', arrived)).toHaveLength(1)
    expect(elementsWithClass(rawView, 'monopoly-auction', { arrival: 'arrived' })).toHaveLength(1)
  })
})

describe('the arrival loader', () => {
  const LOADER_LABEL = 'Tu ficha se está moviendo'

  function purchaseView(): MonopolyView {
    return view({
      phase: 'awaiting_decision',
      pending: { kind: 'purchase', space: 39 },
      actions: [
        { name: 'buy', prompt: 'Comprar', options: [], freeform: false },
        { name: 'decline', prompt: 'No Comprar', options: [], freeform: false },
      ],
    })
  }

  it('shows one status loader with its label while the figure is moving', () => {
    const loaders = elementsWithClass(purchaseView(), 'monopoly-arrival', { arrival: 'moving' })

    expect(loaders).toHaveLength(1)
    expect((loaders[0].props as { role?: string }).role).toBe('status')
    expect((loaders[0].props as { 'aria-label'?: string })['aria-label']).toBe(LOADER_LABEL)
  })

  it('shows no loader while the dice are still rolling', () => {
    expect(
      elementsWithClass(purchaseView(), 'monopoly-arrival', { arrival: 'rolling' }),
    ).toHaveLength(0)
  })

  it('shows no loader once the figure has landed, with or without the prop', () => {
    expect(
      elementsWithClass(purchaseView(), 'monopoly-arrival', { arrival: 'arrived' }),
    ).toHaveLength(0)
    expect(elementsWithClass(purchaseView(), 'monopoly-arrival')).toHaveLength(0)
  })
})
