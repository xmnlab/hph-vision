import {NativeModules, Platform} from 'react-native';
import type {
  PageSize,
  TemplateDocument,
  TemplatePage,
} from '@hiperhealth/hphvision-lib';

type TemplatePrinter = {
  print: (pageSize: PageSize, pages: TemplatePage[]) => Promise<void>;
};

const printer: TemplatePrinter | undefined = NativeModules.HphTemplatePrinter;

export const canPrintTemplate = Platform.OS === 'android' && Boolean(printer);

export const printTemplate = async (
  template: TemplateDocument,
): Promise<void> => {
  if (!printer || !canPrintTemplate) {
    throw new Error('Template printing requires the Android build.');
  }

  await printer.print(template.metadata.pageSize, template.pages);
};
