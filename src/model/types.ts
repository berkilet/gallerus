/**
 * Document model (SPEC 3.6). Elements are a discriminated union on `type`.
 * Colors are stored as palette references (a hue name) so themes re-color diagrams automatically;
 * a raw hex is only stored when the user picks a custom color.
 */
import type { FillStyle, Hue } from '../style/palette';
import type { FontKey, FontWeight } from '../text/fonts';

export const SCHEMA_VERSION = 1;

/** Palette hue ("blue") or custom "#rrggbb". */
export type ColorRef = Hue | `#${string}`;

export type ShapeKind =
  | 'rect'
  | 'roundRect'
  | 'ellipse'
  | 'diamond'
  | 'triangle'
  | 'hexagon'
  | 'star'
  | 'cloud'
  | 'speech'
  | 'sticky'
  // Flowchart set (SPEC 4.1)
  | 'pill'
  | 'parallelogram'
  | 'document'
  | 'documents'
  | 'cylinder'
  | 'subprocess'
  | 'delay'
  | 'manualOp'
  | 'note'
  // General / containers
  | 'table'
  | 'frame'
  | 'groupBox'
  | 'pool'
  // Organisation
  | 'person'
  | 'company'
  // Sequence
  | 'participant'
  | 'actor'
  | 'activation'
  | 'fragment'
  // Mind map
  | 'mindRoot'
  | 'mind'
  // Wireframe (SPEC 4.2): device frames are containers, everything else is one 'wf' kind with a component.
  | 'wfBrowser'
  | 'wfPhone'
  | 'wfTablet'
  | 'wf'
  // Cards (SPEC 4.3)
  | 'card'
  | 'column'
  // Data chart and icon (SPEC 4.1)
  | 'chart'
  | 'icon';

export type ChartKind = 'column' | 'bar' | 'line' | 'area' | 'pie' | 'donut';

export interface ChartSeries {
  name: string;
  values: (number | null)[];
}

/** Data of a chart element: categories (rows) × series (columns). The chart title is the element's `text`. */
export interface ChartData {
  kind: ChartKind;
  labels: string[];
  series: ChartSeries[];
  /** Show the value on every bar / point / slice. */
  showValues?: boolean;
}

export type Priority = 'low' | 'medium' | 'high';

export interface CardLabel {
  text: string;
  color: import('../style/palette').Hue;
}

export type WfComponent =
  // navigation
  | 'navbar'
  | 'sidebar'
  | 'tabs'
  | 'breadcrumb'
  | 'pagination'
  | 'menu'
  // form
  | 'button'
  | 'input'
  | 'textarea'
  | 'search'
  | 'checkbox'
  | 'radio'
  | 'toggle'
  | 'dropdown'
  | 'slider'
  | 'datepicker'
  // content
  | 'heading'
  | 'paragraph'
  | 'list'
  | 'card'
  | 'avatar'
  | 'image'
  | 'icon'
  | 'badge'
  // feedback
  | 'modal'
  | 'alert'
  | 'progress'
  | 'tooltip';

export type WfState = 'normal' | 'selected' | 'disabled' | 'error';

export interface Lane {
  id: string;
  title: string;
  /** Size of the lane across the flow direction (px). */
  size: number;
}

export type FragmentOperator = 'loop' | 'alt' | 'opt' | 'par';

export type StrokeStyle = 'solid' | 'dashed' | 'dotted';
export type HAlign = 'left' | 'center' | 'right';
export type VAlign = 'top' | 'middle' | 'bottom';

export interface ElementStyle {
  color: ColorRef;
  fill: FillStyle;
  stroke: StrokeStyle;
  strokeWidth: number;
  font: FontKey;
  fontSize: number;
  fontWeight: FontWeight;
  align: HAlign;
  valign: VAlign;
  /** Explicit text color; null = automatic from the fill (SPEC 6.1). */
  textColor: ColorRef | null;
}

export interface BaseElement {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Degrees, clockwise, around the element center. */
  rotation: number;
  z: number;
  /** Container (swimlane / frame / column) — used from Phase 3. */
  parentId: string | null;
  groupId: string | null;
  locked: boolean;
  style: ElementStyle;
}

export interface ShapeElement extends BaseElement {
  type: 'shape';
  shape: ShapeKind;
  text: string;
  /** Grow the shape when text overflows. */
  autoGrow: boolean;
  /** Swimlane pool: lanes and orientation (horizontal = lanes stacked top to bottom, flow left → right). */
  lanes?: Lane[];
  orientation?: 'horizontal' | 'vertical';
  /** Table cells, first row is the header. */
  cells?: string[][];
  /** Small tag on company boxes ("SPV", "A.Ş."…). */
  tag?: string;
  /** Sequence combined fragment operator. */
  operator?: FragmentOperator;
  /** Wireframe component (shape 'wf'). Multi-item components keep one item per line of `text`. */
  component?: WfComponent;
  /** Wireframe state: selected = checked / active / on. */
  state?: WfState;
  /** Button style. */
  variant?: 'primary' | 'secondary' | 'link';
  /** Active item index (tabs, nav, menu, pagination) or percentage (slider, progress). */
  value?: number;
  /** Card body (own rich-text JSON; the card title is `text`). */
  body?: import('./rich').RichDoc;
  labels?: CardLabel[];
  /** ISO date (YYYY-MM-DD). */
  due?: string;
  assignee?: string;
  /** Colored strip on top of a card (uses style.color; a priority overrides both). */
  stripe?: boolean;
  /** Card priority; absent = none. Turns the strip on in the priority's colour. */
  priority?: Priority;
  /** Data chart (shape 'chart'). */
  chart?: ChartData;
  /** Icon name from the bundled set (shape 'icon'), kebab-case as in Lucide. */
  icon?: string;
}

export interface TextElement extends BaseElement {
  type: 'text';
  text: string;
  autoGrow: boolean;
}

export type Side = 'top' | 'right' | 'bottom' | 'left';

/** One end of a connector: bound to an element (side + position along it) or free in world space. */
export interface Endpoint {
  /** Bound element, or null for a free end. */
  elementId: string | null;
  /** Side of the bound element; null = automatic (best facing side). */
  side: Side | null;
  /** Position along the side, 0..1 (0.5 = middle). */
  t: number;
  /** World position for free ends (also the last known position of bound ends). */
  x: number;
  y: number;
}

export type Routing = 'straight' | 'orthogonal' | 'curve';
export type Cap = 'none' | 'arrow' | 'triangle' | 'triangleOpen' | 'diamond' | 'diamondOpen' | 'circle';

export interface Point2 {
  x: number;
  y: number;
}

export interface ConnectorElement extends BaseElement {
  type: 'connector';
  routing: Routing;
  start: Endpoint;
  end: Endpoint;
  startCap: Cap;
  endCap: Cap;
  /** Label text (shown on the line). */
  text: string;
  /** Label position along the path, 0..1. */
  labelT: number;
  /** Manually adjusted inner points of an orthogonal route (null = automatic routing). */
  waypoints: Point2[] | null;
  /** Semantic role: mind-map branch or ownership (share percentage) link. */
  role?: 'mind' | 'ownership' | null;
}

export type Element = ShapeElement | TextElement | ConnectorElement;
export type BoxElement = ShapeElement | TextElement;
export type ElementType = Element['type'];

/** Optional description of a document used as a template (SPEC 8). */
export interface DocumentMeta {
  title?: string;
  /** Gallery category: diagram | wireframe | card | mine. */
  category?: 'diagram' | 'wireframe' | 'card' | 'mine';
  /** Mode the editor switches to when the document is opened from the gallery. */
  mode?: 'diagram' | 'wireframe' | 'card';
}

/** Document-wide drawing settings; every field optional and off by default. */
export interface DocumentSettings {
  /** Dots where arrows that shared a stretch of path split up. */
  junctionDots?: boolean;
  /** Arrows running along the same stretch in opposite directions are drawn side by side. */
  separateOpposite?: boolean;
}

export interface TaslakDocument {
  schemaVersion: typeof SCHEMA_VERSION;
  id: string;
  elements: Record<string, Element>;
  meta?: DocumentMeta;
  settings?: DocumentSettings;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
