declare module 'react-native-vector-icons/Ionicons' {
  import * as React from 'react';

  interface IconProps {
    name: string;
    size?: number;
    color?: string;
  }

  const Icon: React.ComponentType<IconProps>;
  export default Icon;
}
