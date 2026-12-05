export type IntakeEntityType =
  | 'organization'
  | 'org_contact'
  | 'hazard_object';

export type ExtractionMethod = 'xlsx' | 'docx';

export type SourceLocator =
  | {
      kind: 'xlsx_cell';
      sheet: string;
      row: number;
      column: number;
      cellAddress: string;
    }
  | {
      kind: 'docx_paragraph';
      paragraph: number;
    }
  | {
      kind: 'docx_table_cell';
      table: number;
      row: number;
      column: number;
    };

export interface ExtractedField {
  sourceFileId: string;
  entityType: IntakeEntityType;
  recordGroup: string;
  fieldPath: string;
  rawValue: string;
  normalizedValue: string | null;
  sourceLocator: SourceLocator;
  extractionMethod: ExtractionMethod;
  warnings: string[];
}

export interface FieldDefinition {
  entityType: IntakeEntityType;
  fieldPath: string;
  aliases: readonly string[];
  isIdentifier?: boolean;
}
