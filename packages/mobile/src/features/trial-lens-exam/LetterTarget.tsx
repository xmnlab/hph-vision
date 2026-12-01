import React from 'react';
import {Image, StyleSheet, View, type ImageSourcePropType} from 'react-native';
import type {Letter} from './chartProtocol';

const images: Record<Letter, ImageSourcePropType> = {
  C: require('./optotypes/c.png'),
  D: require('./optotypes/d.png'),
  H: require('./optotypes/h.png'),
  K: require('./optotypes/k.png'),
  N: require('./optotypes/n.png'),
  O: require('./optotypes/o.png'),
  R: require('./optotypes/r.png'),
  S: require('./optotypes/s.png'),
  V: require('./optotypes/v.png'),
  Z: require('./optotypes/z.png'),
};

export const LetterTarget = ({
  letter,
  size,
  crowded = false,
}: {
  letter: Letter;
  size: number;
  crowded?: boolean;
}) => {
  const bar = size / 5;

  return (
    <View style={[styles.line, {gap: bar}]}>
      {crowded ? (
        <View style={[styles.bar, {width: bar, height: size}]} />
      ) : null}
      <Image
        accessible
        accessibilityLabel={`Test letter ${letter}`}
        fadeDuration={0}
        resizeMode="contain"
        source={images[letter]}
        style={{width: (224 / 192) * size, height: size}}
      />
      {crowded ? (
        <View style={[styles.bar, {width: bar, height: size}]} />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {backgroundColor: '#000'},
  line: {flexDirection: 'row', alignItems: 'center'},
});
