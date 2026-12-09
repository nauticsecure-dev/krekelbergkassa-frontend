import {expect,test} from '@playwright/test';
import nl from '../../src/i18n/messages/nl.json';

test('lower public content remains in the HTML with JavaScript disabled',async({browser,baseURL})=>{
  const context=await browser.newContext({baseURL,javaScriptEnabled:false,viewport:{width:390,height:844}});
  try{const page=await context.newPage();await page.goto('/nl');
    await expect(page.locator('main h1')).toBeVisible();
    const sections=page.locator('main section:not(:first-of-type)');expect(await sections.count()).toBeGreaterThan(0);
    for(const section of await sections.all()){
      await expect(section).toBeVisible();
      expect((await section.textContent())?.trim().length).toBeGreaterThan(20);
    }
    expect(await page.locator('main h2').count()).toBeGreaterThan(2);
    expect(await page.locator('main a[href="/nl/contact"]').count()).toBeGreaterThan(0);
  }finally{await context.close();}
});

test('keyboard service link and mobile menu navigation remain interactive',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/nl');
  const link=page.locator('main a[href="/nl/diensten/winterstalling"]').first();
  await link.scrollIntoViewIfNeeded();await link.focus();await link.press('Enter');await page.waitForURL('**/nl/diensten/winterstalling');
  await expect(page.locator('main h1')).toBeVisible();await page.evaluate(()=>scrollTo(0,0));
  await page.getByRole('button',{name:nl.header.mainMenu,exact:true}).click();
  await page.locator('header a[href="/nl/contact"]:visible').first().click();await page.waitForURL('**/nl/contact');
  await page.locator('form textarea').fill('Keyboard and client navigation check — not submitted.');
});

test('mobile homepage downloads its responsive static hero rather than the full-width original',async({browser})=>{
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1.75});
  try{
    const page=await context.newPage();await page.goto('/nl');
    const hero=page.locator('main [data-cms-image] img').first();
    await expect.poll(()=>hero.evaluate(i=>(i as HTMLImageElement).complete&&(i as HTMLImageElement).naturalWidth>0)).toBe(true);
    expect(await hero.evaluate(i=>(i as HTMLImageElement).currentSrc)).toMatch(/\/optimized\/werf-hero-768\.webp$/);
  }finally{await context.close();}
});

test('contact map waits for its viewport and retains its real configured destination',async({page})=>{
  // Isolate only the external embed document; no form submission or AI request.
  await page.route('https://maps.google.com/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Map document fixture</title>'}));
  await page.setViewportSize({width:390,height:844});
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/nl/contact');
  const map=page.locator('[data-deferred-map]');await expect(map).toHaveCount(1);
  await expect(map.locator('iframe')).toHaveCount(0);
  await map.scrollIntoViewIfNeeded();
  await expect(map.locator('iframe')).toBeVisible();
  await expect(map.locator('iframe')).toHaveAttribute('src',/^https:\/\/maps\.google\.com\/maps\?q=/);
  expect(errors).toEqual([]);
});

for(const locale of ['nl','en','de','fr'])for(const route of ['', '/diensten/winterstalling','/contact']){
  test(`public mobile rendering is intact: ${locale}${route||'/home'}`,async({page})=>{
    await page.setViewportSize({width:390,height:844});
    const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.goto('/'+locale+route);
    await expect(page.locator('main h1')).toBeVisible();
    const hero=page.locator('main [data-cms-image] img').first();
    await expect.poll(()=>hero.evaluate(i=>(i as HTMLImageElement).complete&&(i as HTMLImageElement).naturalWidth>0)).toBe(true);
    expect(await hero.evaluate(i=>getComputedStyle(i).filter)).toBe('none');
    for(const width of [390,768,1440]){
      await page.setViewportSize({width,height:900});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    }
    // Hydrate each lower section and verify links/forms stay available.
    await page.locator('footer').scrollIntoViewIfNeeded();
    if(route==='/contact')await expect(page.locator('form textarea')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
