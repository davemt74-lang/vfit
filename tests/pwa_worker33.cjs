// Exercise the extracted worker in isolation without delivering notifications.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const site = process.argv[2] || 'dist/site'
const scope = 'https://example.test/fitness/'
const events = {}, alerts = [], opened = [], focused = []
let clients = []
const self = {
  location: new URL('meal-worker29.js', scope),
  addEventListener: (name, fn) => { events[name] = fn },
  registration: { showNotification: async (title, options) => alerts.push({title, options}) },
  clients: { matchAll: async () => clients, openWindow: async url => opened.push(url) },
}
vm.runInNewContext(fs.readFileSync(path.join(site, 'meal-worker29.js'), 'utf8'), {URL, self})
const trigger = async (name, data) => {
  let work
  events[name]({...data, waitUntil: promise => { work = promise }})
  assert.ok(work, name)
  await work
}
async function check() {
  for (const ref of ['?invite=private', 'fitness-api.php?action=session', 'studio.php',
                     'meal-offline29.html?token=123', 'phone.html', '../', 'https://example.org/']) {
    events.fetch({request:{url:new URL(ref,scope).href, method:'GET', mode:'navigate', headers:new Headers()},
      respondWith: () => assert.fail('Private request intercepted: ' + ref)})
  }
  await trigger('push', {data:{text:()=>'private note',json:()=>({url:'https://example.org/'})}})
  assert.equal(alerts.length,1)
  assert.equal(alerts[0].options.body,'Time for your daily check-in.')
  assert.equal(alerts[0].options.icon,scope+'app-icon.php?size=192')
  assert.doesNotMatch(JSON.stringify(alerts),/private note|example\.org/)
  let closed=0
  const notification={close:()=>closed++,data:{url:'https://example.org/'}}
  const client=url=>({url,focus:async()=>focused.push(url),navigate:()=>assert.fail('Lost unsaved work')})
  const editor=scope+'index.php#food'
  clients=[client(scope+'phone.html'),client('https://example.org/fitness/'),client(editor)]
  await trigger('notificationclick',{notification})
  assert.deepEqual(focused,[editor])
  assert.deepEqual(opened,[])
  clients=[]
  await trigger('notificationclick',{notification})
  assert.deepEqual(opened,[scope])
  assert.equal(closed,2)
  console.log('PASS private routes bypass worker, generic reminders, focus without losing edits, scoped launch')
}
check().catch(error=>{console.error(error);process.exitCode=1})
