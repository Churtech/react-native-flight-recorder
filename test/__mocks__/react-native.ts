import React from 'react';

function createHostComponent(name: string) {
  return React.forwardRef<unknown, Record<string, unknown>>(
    function MockHostComponent(props, ref) {
      return React.createElement(name, { ...props, ref }, props.children as React.ReactNode);
    },
  );
}

export const View = createHostComponent('View');
export const Text = createHostComponent('Text');
export const TextInput = createHostComponent('TextInput');
export const Pressable = createHostComponent('Pressable');
export const ScrollView = createHostComponent('ScrollView');

export function Modal(props: {
  visible?: boolean;
  children?: React.ReactNode;
  [key: string]: unknown;
}) {
  if (!props.visible) {
    return null;
  }
  return React.createElement('Modal', props, props.children);
}

export function FlatList<T>(props: {
  data: T[];
  renderItem: (info: { item: T; index: number }) => React.ReactNode;
  keyExtractor?: (item: T, index: number) => string;
}) {
  return React.createElement(
    'FlatList',
    {},
    props.data.map((item, index) => {
      const key = props.keyExtractor ? props.keyExtractor(item, index) : String(index);
      return React.createElement(
        React.Fragment,
        { key },
        props.renderItem({ item, index }),
      );
    }),
  );
}

export const Animated = {
  Value: class MockAnimatedValue {
    value: number;
    constructor(v: number) {
      this.value = v;
    }
    setValue(v: number) {
      this.value = v;
    }
  },
  View: createHostComponent('AnimatedView'),
  timing: (_value: unknown, _config: unknown) => ({
    start: (cb?: () => void) => cb?.(),
  }),
  parallel: (animations: Array<{ start: (cb?: () => void) => void }>) => ({
    start: (cb?: () => void) => {
      for (const anim of animations) {
        anim.start();
      }
      cb?.();
    },
  }),
};

export const StyleSheet = {
  hairlineWidth: 0.5,
  create: <T extends Record<string, unknown>>(styles: T): T => styles,
};

export const Dimensions = {
  get: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
};

export const Platform = {
  OS: 'ios',
  select: <T,>(specifics: { ios?: T; android?: T; default?: T }): T | undefined =>
    specifics.ios ?? specifics.default,
};

export const Alert = {
  alert: (
    _title: string,
    _message?: string,
    buttons?: Array<{ text?: string; style?: string; onPress?: () => void }>,
  ) => {
    const destructive = buttons?.find((b) => b.style === 'destructive');
    destructive?.onPress?.();
  },
};

export const Share = {
  share: async (_content: { title?: string; message?: string; url?: string }) => ({
    action: 'sharedAction',
  }),
};

export const Vibration = {
  vibrate: (_duration?: number) => undefined,
};
