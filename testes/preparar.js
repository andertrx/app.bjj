// O mock oficial do Reanimated 4.7 não inicia fora do aparelho; os testes só precisam dos componentes parados.
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (c) => c },
    useReducedMotion: () => false,
    cubicBezier: () => 'linear',
  };
});
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
