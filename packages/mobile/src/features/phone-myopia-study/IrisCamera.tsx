import React from 'react';
import {
  Platform,
  StyleSheet,
  UIManager,
  requireNativeComponent,
  type NativeSyntheticEvent,
  type ViewProps,
} from 'react-native';

export type CameraReading = {
  status: 'tracking' | 'align' | 'cameraUnavailable' | 'cameraUncalibrated';
  distanceCm?: number;
  pixelsPerMm: number;
};

type CameraProps = ViewProps & {
  eye: 'right' | 'left';
  onIrisReading: (event: NativeSyntheticEvent<CameraReading>) => void;
};

const viewName = 'HphIrisCamera';
const NativeCamera =
  Platform.OS === 'android' && UIManager.getViewManagerConfig(viewName)
    ? requireNativeComponent<CameraProps>(viewName)
    : undefined;

export const isIrisCameraAvailable = Boolean(NativeCamera);

export const IrisCamera = ({eye, onIrisReading}: CameraProps) =>
  NativeCamera ? (
    <NativeCamera
      eye={eye}
      onIrisReading={onIrisReading}
      style={styles.camera}
    />
  ) : null;

const styles = StyleSheet.create({
  camera: {position: 'absolute', width: 1, height: 1},
});
