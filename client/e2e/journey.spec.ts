import { expect, test } from '@playwright/test';

// Most important customer journey on a mobile viewport: register -> add to cart -> address -> order -> submit payment reference.
test('customer can register, order and submit a payment reference', async ({ page }) => {
  const phone = `09${Math.floor(10000000 + Math.random() * 89999999)}`;
  await page.goto('/');
  await page.getByRole('button', { name: /switch language/i }).first().click(); // Amharic is default -> English
  await expect(page.getByRole('link', { name: 'Shop now' })).toBeVisible();
  await page.goto('/register');
  await page.getByLabel('Phone number').fill(phone);
  await page.getByLabel('Password', { exact: true }).fill('Secret123');
  await page.getByLabel('Confirm password').fill('Secret123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.goto('/shop');
  await page.getByRole('button', { name: /Add to cart/ }).first().click();
  await page.getByRole('link', { name: 'Cart' }).last().click();
  await page.getByRole('button', { name: 'Checkout' }).click();
  await page.getByLabel('Recipient name').fill('Abebe Kebede');
  await page.getByLabel('Recipient phone').fill('0912345678');
  await page.getByLabel('Delivery area').selectOption({ index: 1 });
  await page.getByLabel('Landmark').fill('Near the market');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page.getByText('Pay by bank transfer')).toBeVisible();
  await page.getByLabel('Transaction reference number').fill('FT24TEST0001');
  await page.getByRole('button', { name: 'Submit payment details' }).click();
  await expect(page.getByText(/not confirmed until the payment is verified/)).toBeVisible();
});
