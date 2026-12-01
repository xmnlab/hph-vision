import React, {useMemo, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {
  generateTemplateDocument,
  type PageSize,
  type TemplateOptions,
} from '@hiperhealth/hphvision-lib';
import {InfoCard} from '../../components/feedback/InfoCard';
import {PrimaryButton} from '../../components/forms/PrimaryButton';
import {Screen} from '../../components/layout/Screen';
import {
  canPrintTemplate,
  printTemplate,
} from '../../integrations/printing/printTemplate';
import {useHphVisionApp} from '../../state/sessionStore';
import {colors, radii, spacing, typography} from '../../theme';
import {formatMillimeters} from '../../utils/format';

const pageSizes: PageSize[] = ['LETTER', 'A4'];

export const TemplateGenerationScreen = () => {
  const {state, actions} = useHphVisionApp();
  const [pageSize, setPageSize] = useState<PageSize>('LETTER');
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState(false);
  const phone = state.phoneGeometry;
  const options = useMemo<TemplateOptions>(
    () => ({
      pageSize,
      cardboardThicknessMm: 1.5,
      eyeToScreenDistanceMm: 220,
      includeAssemblyInstructions: true,
    }),
    [pageSize],
  );
  const templateResult = useMemo(
    () => (phone ? generateTemplateDocument(phone, options) : undefined),
    [options, phone],
  );
  const templateDocument = templateResult?.ok
    ? templateResult.value
    : undefined;
  const templateErrorBody =
    templateResult && !templateResult.ok
      ? templateResult.errors.map(error => error.message).join(' ')
      : '';

  const saveAndContinue = () => {
    if (!templateDocument) {
      return;
    }

    actions.saveTemplateDocument(templateDocument);
    actions.navigate('visorAssembly');
  };

  const openPrintDialog = async () => {
    if (!templateDocument) {
      return;
    }

    setPrinting(true);
    setPrintError(false);
    try {
      await printTemplate(templateDocument);
    } catch {
      setPrintError(true);
    } finally {
      setPrinting(false);
    }
  };

  if (!phone) {
    return (
      <Screen
        route="templateGeneration"
        subtitle="Device geometry is required first.">
        <InfoCard
          title="Missing device calibration"
          body="Return to device calibration and save a valid phone geometry before generating the template."
          tone="warning"
        />
        <PrimaryButton
          label="Go to device calibration"
          onPress={() => actions.navigate('deviceCalibration')}
        />
      </Screen>
    );
  }

  return (
    <Screen
      route="templateGeneration"
      subtitle="Print at actual size and check the 50 mm square before cutting. Dashed lines are folds. Dotted lines are guides.">
      <View style={styles.choiceWrap}>
        {pageSizes.map(size => (
          <Pressable
            accessibilityRole="button"
            key={size}
            onPress={() => setPageSize(size)}
            style={[
              styles.choice,
              pageSize === size ? styles.choiceSelected : styles.choicePlain,
            ]}>
            <Text
              style={[
                styles.choiceText,
                pageSize === size
                  ? styles.choiceTextSelected
                  : styles.choiceTextPlain,
              ]}>
              {size}
            </Text>
          </Pressable>
        ))}
      </View>
      {templateDocument ? (
        <View style={styles.previewCard}>
          <Text style={styles.previewTitle}>Template preview</Text>
          <Text style={styles.previewLine}>
            Model: {templateDocument.metadata.generatedForModel}
          </Text>
          <Text style={styles.previewLine}>
            Pages: {templateDocument.pages.length}
          </Text>
          <Text style={styles.previewLine}>
            Phone body:{' '}
            {formatMillimeters(templateDocument.metadata.phoneBodyWidthMm)} ×{' '}
            {formatMillimeters(templateDocument.metadata.phoneBodyHeightMm)}
          </Text>
          <Text style={styles.previewLine}>
            Eye-to-screen distance:{' '}
            {formatMillimeters(templateDocument.metadata.eyeToScreenDistanceMm)}
          </Text>
          <Text style={styles.previewLine}>
            Calibration marks: {templateDocument.calibrationMarks.length}
          </Text>
          <Text style={styles.previewLine}>
            Assembly steps: {templateDocument.instructions.length}
          </Text>
        </View>
      ) : (
        <InfoCard
          title="Template cannot be generated"
          body={templateErrorBody}
          tone="danger"
        />
      )}
      {!canPrintTemplate || printError ? (
        <InfoCard
          title="Printing unavailable"
          body={
            canPrintTemplate
              ? 'Try opening the Android print dialog again.'
              : 'Open the Android build to print or save the template.'
          }
          tone="warning"
        />
      ) : null}
      <PrimaryButton
        label="Print or save PDF"
        disabled={!templateDocument || !canPrintTemplate || printing}
        onPress={openPrintDialog}
      />
      <PrimaryButton
        label="Assembly instructions"
        disabled={!templateDocument}
        variant="secondary"
        onPress={saveAndContinue}
      />
    </Screen>
  );
};

const styles = StyleSheet.create({
  choice: {
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  choicePlain: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
  },
  choiceSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  choiceText: {
    fontSize: typography.body,
    fontWeight: '800',
  },
  choiceTextPlain: {
    color: colors.text,
  },
  choiceTextSelected: {
    color: colors.textInverted,
  },
  choiceWrap: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  previewCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.lg,
    borderWidth: 1,
    marginBottom: spacing.md,
    padding: spacing.lg,
  },
  previewLine: {
    color: colors.textMuted,
    fontSize: typography.body,
    lineHeight: 24,
  },
  previewTitle: {
    color: colors.text,
    fontSize: typography.subheading,
    fontWeight: '800',
    marginBottom: spacing.sm,
  },
});
