const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../src/core.js');
const values=C.extract({exif:{
    Make:{description:'Canon'},Model:{description:'Canon EOS R'},ExposureTime:{value:[1,125]},
    FNumber:{value:[28,10]},FocalLength:{value:[50,1]},ISOSpeedRatings:{description:'400'},
    DateTimeOriginal:{description:'2020:01:02 03:04:05'},Artist:{description:'Photographer X'}
},gps:{Latitude:1,Longitude:-2}},6000,4000);
test('EXIF rational exposure and unique manufacturer',()=>{
assert.equal(values.camera,'Canon EOS R');assert.equal(values.shutter,'1/125 s');
assert.equal(values.aperture,'f/2.8');assert.equal(values.iso,'ISO 400');
assert.equal(values.focal,'50 mm');assert.equal(values.date,'2020-01-02 03:04:05')
});
test('sensitive fields are opt-in across report formats',()=>{
for(const type of ['txt','json','csv']){
const out=C.report([{values}],{show:C.defaults},type);
for(const text of ['Photographer X','2020-01','-2.00000'])assert.ok(!out.includes(text))
}
assert.equal(C.selected({values},{show:['gps']}).gps,'1.00000, -2.00000')
});
test('CSV escapes quotes and guards formulas',()=>{
const out=C.report([{values:{title:'=1+1',note:'one, "two"'}}],{show:['title','note']},'csv');
assert.ok(out.includes("'=1+1"));assert.ok(out.includes('one, ""two""'))
});
test('missing tags allow manual captions',()=>{
const d=C.extract({},10,20);
assert.equal(d.size,'10 × 20');assert.equal(d.camera,'');
d.note='Manual';assert.equal(C.selected({values:d},{show:C.defaults}).note,'Manual')
});
test('rotation, crop and pixel limits include the frame',()=>{
for(const ratio of ['Original','1:1','4:5','16:9','9:16'])for(const turn of [0,90,180,270]){
const g=C.geometry(8000,6000,{ratio,turn,margin:5,band:18},4096);
assert.ok(Math.max(g.W,g.H)<=4096);
assert.ok(g.W*g.H<=24000000);
assert.ok(g.cw>0&&g.ch>0);
if(ratio==='Original')assert.ok(Math.abs(g.cw/g.ch-(turn%180?3/4:4/3))<.001)
}
});
