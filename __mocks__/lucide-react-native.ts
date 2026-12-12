/// <reference types="node" />
import React from 'react';
import { View } from 'react-native';

const IconMock = (props: Record<string, unknown>) => React.createElement(View, props);

const handler: ProxyHandler<Record<string, unknown>> = {
  get: (_target, prop) => {
    if (prop === '__esModule') return true;
    return IconMock;
  },
};

module.exports = new Proxy({}, handler);
