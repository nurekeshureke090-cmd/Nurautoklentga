from PIL import Image,ImageFont,ImageDraw
lines=[
("ALESIA   /   GAUL     •     52 BC","The besieger was surrounded."),
("THE HILLTOP","Vercingetorix held the high ground."),
("THE INNER LINE","Caesar sealed the roads out of Alesia."),
("THE OUTER LINE","Then he built a second wall facing out."),
("THE RELIEF ARMY","A second Gallic army closed in on Rome."),
("BETWEEN TWO FRONTS","The Romans had to defend both walls."),
("THE NORTHERN SLOPE","The Gauls struck where the ground rose."),
("THE BREACH","Roman reserves rushed to the weak point."),
("THE COUNTERMOVE","Caesar sent cavalry around the flank."),
("THE REAR","The riders fell on the attackers from behind."),
("THE ROUT","The relief army broke. Alesia stood alone."),
("THE SURRENDER","Vercingetorix surrendered the next day.")]
with open("titles.raw","wb") as out:
 for i,(k,v) in enumerate(lines):
  im=Image.new("L",(1100,118));d=ImageDraw.Draw(im)
  d.text((0,2),"  ".join(('%02d'%(i+1),' / ',k)),font=ImageFont.truetype('DejaVuSans-Bold.ttf',19),fill=255)
  d.text((0,36),v,font=ImageFont.truetype('DejaVuSerif.ttf',43),fill=255)
  assert im.getbbox()[2]<1099
  out.write(im.tobytes())
