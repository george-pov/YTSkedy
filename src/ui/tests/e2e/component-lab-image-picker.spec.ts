import { expect, test } from '@playwright/test';

test('image pickers handle paste independently and respect disabled state', async ({ page }) => {
  await page.goto('/component-lab');
  await page.getByRole('button', { name: 'Image Picker', exact: true }).click();
  const background = page.getByRole('group', { name: 'Choose Background' });
  const portrait = page.getByRole('group', { name: 'Choose Portrait' });
  const disabled = page.getByRole('group', { name: 'Choose image' });

  await background.locator('input[type=file]').setInputFiles({
    name: 'background.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('background'),
  });
  await portrait.getByText(/click here/).click();
  await expect(portrait).toBeFocused();

  const handled = await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/plain', 'https://example.org/image.png');
    const paste = (target: Element) =>
      !target.dispatchEvent(
        new ClipboardEvent('paste', {
          bubbles: true,
          cancelable: true,
          clipboardData: data,
        }),
      );
    const focused = document.activeElement!;
    const text = paste(focused);
    data.items.add(new File(['image'], 'portrait.png', { type: 'image/png' }));
    const image = paste(focused);
    const disabled = paste(document.querySelector('app-image-picker[aria-disabled="true"]')!);
    return { text, image, disabled };
  });
  expect(handled).toEqual({ text: false, image: true, disabled: false });
  await expect(background).toContainText('background.jpg');
  await expect(portrait).toContainText('portrait.png');
  await expect(disabled.getByRole('button')).toBeDisabled();
});
