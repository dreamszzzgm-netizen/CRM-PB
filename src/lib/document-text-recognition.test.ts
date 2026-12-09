import { describe, expect, it } from 'vitest';
import { detectDocumentKind, normalizePlainText, recognizeDocumentFromText } from './document-text-recognition';

const CARD_TEXT = `
Карта партнёра
Полное наименование: Общество с ограниченной ответственностью "РОЩА"
Сокращённое наименование: ООО "РОЩА"
ИНН: 7707083893
КПП: 770701001
ОГРН: 1027700132195
Юридический адрес: 125009, г. Москва, ул. Тверская, д. 10, стр. 2
Фактический адрес: г. Москва, ул. Тверская, д. 10
Генеральный директор: Иванов Иван Иванович
Телефон: +7 (495) 123-45-67
Email: info@roscha.ru
Банк: ПАО СБЕРБАНК
БИК: 044525225
р/с: 40702810438000012345
к/с: 30101810400000000225
`;

describe('recognizeDocumentFromText', () => {
  it('извлекает реквизиты организации из карты партнёра', () => {
    const payload = recognizeDocumentFromText(CARD_TEXT, 'karta.pdf');

    expect(payload.detectedDocKind).toBe('Карта партнёра');
    expect(payload.organization.fullName.value).toBe('Общество с ограниченной ответственностью "РОЩА"');
    expect(payload.organization.shortName.value).toBe('ООО "РОЩА"');
    expect(payload.organization.inn.value).toBe('7707083893');
    expect(payload.organization.kpp.value).toBe('770701001');
    expect(payload.organization.ogrn.value).toBe('1027700132195');
    expect(payload.organization.legalAddress.value).toContain('г. Москва');
    expect(payload.organization.legalAddress.value).toContain('Тверская');
    expect(payload.organization.actualAddress.value).toContain('Тверская');
    expect(payload.organization.director.value).toBe('Иванов Иван Иванович');
    expect(payload.organization.directorPosition.value).toBe('Генеральный директор');
    expect(payload.organization.phone.value).toBe('+7 (495) 123-45-67');
    expect(payload.organization.email.value).toBe('info@roscha.ru');
    expect(payload.organization.bik.value).toBe('044525225');
    expect(payload.organization.settlementAccount.value).toBe('40702810438000012345');
    expect(payload.organization.correspondentAccount.value).toBe('30101810400000000225');
    expect(payload.isScanOrImage).toBe(false);
  });

  it('каждое заполненное поле сопровождается цитатой-источником', () => {
    const payload = recognizeDocumentFromText(CARD_TEXT);
    expect(payload.organization.inn.sourceExcerpt).toContain('ИНН');
    expect(payload.organization.director.sourceExcerpt).toContain('Генеральный директор');
  });

  it('находит ИНН по контрольной сумме, когда метка отсутствует', () => {
    const payload = recognizeDocumentFromText(
      'Договор поставки\nКонтрагент 7707083893 обязуется поставить продукцию.'
    );
    expect(payload.organization.inn.value).toBe('7707083893');
  });

  it('не выдумывает данные в пустом документе', () => {
    const payload = recognizeDocumentFromText('   \n\n  ');
    expect(payload.detectedDocKind).toBe('Документ');
    expect(payload.organization.fullName.value).toBe('');
    expect(payload.organization.inn.value).toBe('');
    expect(payload.organization.ogrn.value).toBe('');
    expect(payload.organization.legalAddress.value).toBe('');
    expect(payload.hazardObject.name.value).toBe('');
    expect(payload.expertise.conclusionNumber.value).toBe('');
  });

  it('извлекает ОПО и класс опасности из сведений, характеризующих ОПО', () => {
    const payload = recognizeDocumentFromText(`
Сведения, характеризующие опасный производственный объект
Наименование ОПО: Сеть газопотребления
Регистрационный номер: А01-12345-0001
Класс опасности: III
Адрес: г. Каменка, ул. Пирогова, д. 2
`);

    expect(payload.detectedDocKind).toBe('Сведения, характеризующие ОПО');
    expect(payload.hazardObject.name.value).toBe('Сеть газопотребления');
    expect(payload.hazardObject.regNumber.value).toBe('А01-12345-0001');
    expect(payload.hazardObject.hazardClass.value).toBe('III');
    expect(payload.hazardObject.address.value).toContain('Каменка');
  });

  it('определяет заключение ЭПБ и его реквизиты', () => {
    const payload = recognizeDocumentFromText(`
ЗАКЛЮЧЕНИЕ ЭКСПЕРТИЗЫ ПРОМЫШЛЕННОЙ БЕЗОПАСНОСТИ
Заключение экспертизы № 42-ТУ-2025 от 12.03.2025
Действительно до 12.03.2030
`);

    expect(payload.detectedDocKind).toBe('Заключение ЭПБ');
    expect(payload.expertise.conclusionNumber.value).toBe('42-ТУ-2025');
    expect(payload.expertise.conclusionDate.value).toBe('12.03.2025');
    expect(payload.expertise.validUntil.value).toBe('12.03.2030');
  });
});

describe('detectDocumentKind', () => {
  it('распознаёт вид документа по ключевым словам', () => {
    expect(detectDocumentKind('СВИДЕТЕЛЬСТВО О РЕГИСТРАЦИИ ОПО')).toBe('Свидетельство о регистрации ОПО');
    expect(detectDocumentKind('Выписка из ЕГРЮЛ')).toBe('Выписка из ЕГРЮЛ');
    expect(detectDocumentKind('произвольный текст без признаков')).toBe('Документ');
  });
});

describe('normalizePlainText', () => {
  it('убирает NBSP, лишние пробелы и пустые строки', () => {
    expect(normalizePlainText('ИНН\u00a0 7707083893\n\n\nКПП   770701001')).toBe(
      'ИНН 7707083893\nКПП 770701001'
    );
  });
});
