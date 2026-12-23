"""First content for the Telegram Mini App: lessons and quiz questions, in Khmer and English.

Inserted once, only into empty tables (seed_mini_content). After that the admin panel owns the text,
so an admin's edits are never overwritten by a restart.

Lesson text format: "## Heading", "- bullet", "! warning box", anything else is a paragraph.
Khmer: please have a native speaker review before the final.
"""

from typing import Any, Dict, List

from sqlalchemy.orm import Session

from app.models import MiniLesson, MiniQuizQuestion

LESSONS: List[Dict[str, Any]] = [
    {
        "slug": "satellite-detection", "category": "detection", "icon": "🛰️",
        "title_en": "Satellite Fire Detection", "title_km": "ការរកឃើញភ្លើងតាមផ្កាយរណប",
        "content_en": """Satellites can see unusual heat on the ground from space. PreyLang AI uses this open data from NASA.

## How it works
- NASA FIRMS publishes heat points found by the VIIRS sensor on the NOAA-20 and NOAA-21 satellites.
- Another sensor, MODIS, does similar work with less detail. PreyLang AI does not use MODIS.
- Each VIIRS point covers an area of about 375 metres, so the real fire can be anywhere inside it.
- The satellites pass over Cambodia only a few times each day.

## What a hotspot means
- A hotspot is a place where the satellite saw strong heat. It is a possible fire, not a confirmed fire.
- It can also be farm burning, or another hot place such as a factory.
- People on the ground must check before anyone can confirm a fire.

## What satellites can miss
- Small fires and short fires
- Fires under clouds, thick smoke or tall trees
- Fires that start after the satellite has passed
! No hotspot on the map does not prove that there is no fire. If you see danger, move away and call for help.""",
        "content_km": """ផ្កាយរណបអាចមើលឃើញកម្តៅមិនធម្មតានៅលើដីពីទីអវកាស។ PreyLang AI ប្រើទិន្នន័យបើកទូលាយនេះពី NASA។

## របៀបដំណើរការ
- NASA FIRMS ផ្សព្វផ្សាយចំណុចកម្តៅដែលរកឃើញដោយឧបករណ៍ VIIRS លើផ្កាយរណប NOAA-20 និង NOAA-21។
- ឧបករណ៍មួយទៀតឈ្មោះ MODIS ធ្វើការស្រដៀងគ្នា ប៉ុន្តែមានភាពលម្អិតតិចជាង។ PreyLang AI មិនប្រើ MODIS ទេ។
- ចំណុច VIIRS នីមួយៗគ្របដណ្តប់តំបន់ប្រហែល 375 ម៉ែត្រ ដូច្នេះភ្លើងពិតអាចនៅកន្លែងណាមួយក្នុងតំបន់នោះ។
- ផ្កាយរណបឆ្លងកាត់កម្ពុជាតែពីរបីដងប៉ុណ្ណោះក្នុងមួយថ្ងៃ។

## តើចំណុចក្តៅមានន័យដូចម្តេច?
- ចំណុចក្តៅ គឺជាកន្លែងដែលផ្កាយរណបឃើញកម្តៅខ្លាំង។ វាអាចជាភ្លើង ប៉ុន្តែមិនទាន់បានបញ្ជាក់ទេ។
- វាក៏អាចជាការដុតចម្ការ ឬកន្លែងក្តៅផ្សេងទៀត ដូចជារោងចក្រ។
- ត្រូវមានមនុស្សពិនិត្យនៅទីតាំងផ្ទាល់ជាមុនសិន ទើបអាចបញ្ជាក់ថាជាភ្លើងបាន។

## អ្វីដែលផ្កាយរណបអាចមើលរំលង
- ភ្លើងតូចៗ និងភ្លើងដែលឆេះរយៈពេលខ្លី
- ភ្លើងនៅក្រោមពពក ផ្សែងក្រាស់ ឬដើមឈើខ្ពស់ៗ
- ភ្លើងដែលចាប់ផ្តើមក្រោយពេលផ្កាយរណបឆ្លងកាត់
! គ្មានចំណុចក្តៅលើផែនទី មិនមែនបញ្ជាក់ថាគ្មានភ្លើងទេ។ បើអ្នកឃើញគ្រោះថ្នាក់ សូមចាកចេញ ហើយហៅជំនួយ។""",
    },
    {
        "slug": "wildfire-risk", "category": "detection", "icon": "🌤️",
        "title_en": "Wildfire Risk Factors", "title_km": "កត្តាហានិភ័យភ្លើងឆេះព្រៃ",
        "content_en": """Some days are more dangerous than others. These conditions help a fire start more easily and spread faster.

## Temperature
Hot days dry out leaves and grass, so they catch fire more easily.

## Dry vegetation
Dry leaves, grass and branches on the forest floor are fuel. The more dry fuel there is, the stronger a fire can become.

## Wind
Wind gives a fire more air, pushes it forward and can carry sparks to new places.

## Drought
After many days without rain, the soil and plants hold little water. In Cambodia the dry season is roughly November to April, and this is when most fires are seen.

## Education and forecast are different
- This lesson is general education. It does not tell you the danger in your area today.
- The PreyLang AI model gives a different number: the chance that NASA detects fire again in the same area tomorrow. It is an estimate, not an official warning.
! Always follow the advice of your local authorities first.""",
        "content_km": """ថ្ងៃខ្លះមានគ្រោះថ្នាក់ជាងថ្ងៃផ្សេងទៀត។ លក្ខខណ្ឌទាំងនេះធ្វើឱ្យភ្លើងងាយឆេះ និងរាលដាលលឿន។

## សីតុណ្ហភាព
ថ្ងៃក្តៅធ្វើឱ្យស្លឹកឈើ និងស្មៅស្ងួត ដូច្នេះវាងាយឆេះ។

## រុក្ខជាតិស្ងួត
ស្លឹកឈើ ស្មៅ និងមែកឈើស្ងួតនៅលើដីព្រៃ គឺជាឥន្ធនៈ។ បើមានឥន្ធនៈស្ងួតកាន់តែច្រើន ភ្លើងអាចកាន់តែខ្លាំង។

## ខ្យល់
ខ្យល់ផ្តល់ខ្យល់អាកាសដល់ភ្លើង រុញភ្លើងទៅមុខ ហើយអាចនាំផ្កាភ្លើងទៅកន្លែងថ្មី។

## ភាពរាំងស្ងួត
ក្រោយពេលគ្មានភ្លៀងច្រើនថ្ងៃ ដី និងរុក្ខជាតិមានជាតិទឹកតិច។ នៅកម្ពុជា រដូវប្រាំងមានប្រហែលពីខែវិច្ឆិកា ដល់ខែមេសា ហើយជាពេលដែលគេឃើញភ្លើងច្រើនបំផុត។

## ការអប់រំ និងការព្យាករណ៍ខុសគ្នា
- មេរៀននេះជាចំណេះដឹងទូទៅ។ វាមិនប្រាប់អំពីគ្រោះថ្នាក់នៅតំបន់របស់អ្នកថ្ងៃនេះទេ។
- ម៉ូដែល PreyLang AI ផ្តល់លេខមួយផ្សេង៖ ឱកាសដែល NASA រកឃើញភ្លើងម្តងទៀតក្នុងតំបន់ដដែលនៅថ្ងៃស្អែក។ វាជាការប៉ាន់ស្មាន មិនមែនជាការព្រមានផ្លូវការទេ។
! សូមធ្វើតាមការណែនាំរបស់អាជ្ញាធរមូលដ្ឋានជាមុនជានិច្ច។""",
    },
    {
        "slug": "understanding-wildfires", "category": "education", "icon": "🔥",
        "title_en": "Understanding Wildfires", "title_km": "ស្វែងយល់អំពីភ្លើងឆេះព្រៃ",
        "content_en": """A wildfire is a fire that burns out of control in a forest, grassland or other natural area.

## Common causes
- Burning farmland or rubbish near a forest
- Campfires and cooking fires that were not put out completely
- Cigarettes thrown on dry leaves
- Fires lit for hunting or collecting honey
- Lightning. This is natural, but many fires are started by people.

## Impact on nature
- Young trees and seeds are lost, so the forest takes many years to recover.
- Animals lose their food and homes.
- Soil without plants is washed away more easily by rain.

## Impact on people
- Smoke can harm breathing, especially for children, older people and people who are ill.
- Families can lose homes, crops and forest products such as resin.
- Fires release carbon dioxide, which adds to climate change.

Most fires caused by people can be prevented. That is why your community matters.""",
        "content_km": """ភ្លើងឆេះព្រៃ គឺជាភ្លើងដែលឆេះរាលដាលដោយមិនអាចគ្រប់គ្រងបាន នៅក្នុងព្រៃ វាលស្មៅ ឬតំបន់ធម្មជាតិផ្សេងទៀត។

## មូលហេតុទូទៅ
- ការដុតដីចម្ការ ឬសំរាមនៅជិតព្រៃ
- ភ្លើងបោះតង់ និងភ្លើងចម្អិនអាហារដែលមិនបានពន្លត់ឱ្យអស់
- ការបោះកន្ទុយបារីលើស្លឹកឈើស្ងួត
- ការដុតភ្លើងដើម្បីបរបាញ់ ឬយកទឹកឃ្មុំ
- រន្ទះបាញ់។ នេះជាមូលហេតុធម្មជាតិ ប៉ុន្តែភ្លើងជាច្រើនបង្កឡើងដោយមនុស្ស។

## ផលប៉ះពាល់លើធម្មជាតិ
- កូនឈើ និងគ្រាប់ពូជត្រូវខូចខាត ដូច្នេះព្រៃត្រូវការពេលច្រើនឆ្នាំដើម្បីដុះឡើងវិញ។
- សត្វព្រៃបាត់បង់ចំណី និងជម្រក។
- ដីដែលគ្មានរុក្ខជាតិងាយហូរច្រោះដោយទឹកភ្លៀង។

## ផលប៉ះពាល់លើមនុស្ស
- ផ្សែងអាចប៉ះពាល់ដល់ការដកដង្ហើម ជាពិសេសកុមារ មនុស្សចាស់ និងអ្នកមានជំងឺ។
- គ្រួសារអាចបាត់បង់ផ្ទះ ដំណាំ និងអនុផលព្រៃឈើ ដូចជាជ័រទឹក។
- ភ្លើងបញ្ចេញឧស្ម័នកាបូនិក ដែលបន្ថែមលើការប្រែប្រួលអាកាសធាតុ។

ភ្លើងភាគច្រើនដែលបង្កដោយមនុស្សអាចបង្ការបាន។ ហេតុនេះហើយ សហគមន៍របស់អ្នកមានសារៈសំខាន់។""",
    },
    {
        "slug": "wildfire-prevention", "category": "education", "icon": "🌳",
        "title_en": "Wildfire Prevention", "title_km": "ការបង្ការភ្លើងឆេះព្រៃ",
        "content_en": """Small, careful actions can stop a big fire before it starts.

## Use fire responsibly outdoors
- Do not light a fire on hot, dry or windy days.
- Clear dry leaves and grass from around a cooking fire.
- Never leave a fire alone, even for a short time.
- Before you leave, pour water on it and stir the ashes until they are cold.

## Prevent accidents
- Never throw cigarettes or matches on the ground.
- Do not park a hot motorbike or car on dry grass.
- Keep matches and lighters away from children.

## Follow local rules
- Ask your commune or local forest officials before burning farmland. Some burning is not allowed.
- If possible, choose another way: turn crop waste into compost or animal feed.

## Protect the forest together
- Join community forest activities.
- Tell neighbours about the risk in the dry season.
- If you see smoke or fire, stay away and tell local authorities.""",
        "content_km": """សកម្មភាពតូចៗដោយប្រុងប្រយ័ត្ន អាចបញ្ឈប់ភ្លើងធំមុនពេលវាចាប់ផ្តើម។

## ប្រើភ្លើងខាងក្រៅដោយទំនួលខុសត្រូវ
- កុំដុតភ្លើងនៅថ្ងៃក្តៅ ស្ងួត ឬមានខ្យល់ខ្លាំង។
- សម្អាតស្លឹកឈើ និងស្មៅស្ងួតជុំវិញភ្លើងចម្អិនអាហារ។
- កុំទុកភ្លើងចោល ទោះបីមួយភ្លែតក៏ដោយ។
- មុនចាកចេញ សូមចាក់ទឹកលើភ្លើង ហើយកូរផេះរហូតដល់ត្រជាក់។

## បង្ការគ្រោះថ្នាក់ចៃដន្យ
- កុំបោះបារី ឬឈើគូសលើដី។
- កុំចតម៉ូតូ ឬរថយន្តដែលកំពុងក្តៅលើស្មៅស្ងួត។
- ទុកឈើគូស និងដែកកេះឱ្យឆ្ងាយពីកុមារ។

## គោរពតាមច្បាប់មូលដ្ឋាន
- សូមសួរឃុំ ឬមន្ត្រីព្រៃឈើមូលដ្ឋានមុនពេលដុតដីចម្ការ។ ការដុតខ្លះមិនត្រូវបានអនុញ្ញាតទេ។
- បើអាច សូមជ្រើសរើសវិធីផ្សេង៖ យកកាកសំណល់ដំណាំធ្វើជីកំប៉ុស ឬចំណីសត្វ។

## ការពារព្រៃឈើទាំងអស់គ្នា
- ចូលរួមសកម្មភាពព្រៃសហគមន៍។
- ប្រាប់អ្នកជិតខាងអំពីហានិភ័យនៅរដូវប្រាំង។
- បើឃើញផ្សែង ឬភ្លើង សូមនៅឱ្យឆ្ងាយ ហើយប្រាប់អាជ្ញាធរមូលដ្ឋាន។""",
    },
    {
        "slug": "wildfire-safety", "category": "education", "icon": "🛡️",
        "title_en": "Wildfire Safety", "title_km": "សុវត្ថិភាពពេលមានភ្លើងឆេះព្រៃ",
        "content_en": """Your life is more important than any building, crop or photo.
! In danger, move away first. Then call 118 (fire), 119 (ambulance) or 117 (police).

## If you see a wildfire
- Move away from the fire and smoke. Do not go closer to look or take a photo.
- Do not try to fight a wildfire yourself. Leave this to trained people.
- Warn people near you and tell local authorities where it is.

## Protect yourself from smoke
- Go indoors if it is safe there, and close doors and windows.
- A well-fitting N95 mask can reduce smoke particles. A cloth mask gives much less protection.
- Help children, older people, pregnant women and people with asthma or heart disease first.
- Get medical help for trouble breathing, chest pain or confusion.

## If you must leave
- Leave early. Do not wait until you see flames.
- Follow the route given by local authorities and stay away from smoke.
- Fire often moves quickly uphill, so avoid going up a slope above a fire.
- Return only when the authorities say you can.""",
        "content_km": """ជីវិតរបស់អ្នកសំខាន់ជាងអគារ ដំណាំ ឬរូបថតណាមួយ។
! បើមានគ្រោះថ្នាក់ សូមចាកចេញជាមុនសិន។ បន្ទាប់មកហៅ 118 (ពន្លត់អគ្គិភ័យ) 119 (រថយន្តសង្គ្រោះ) ឬ 117 (នគរបាល)។

## បើអ្នកឃើញភ្លើងឆេះព្រៃ
- ចាកចេញឱ្យឆ្ងាយពីភ្លើង និងផ្សែង។ កុំចូលទៅជិតដើម្បីមើល ឬថតរូប។
- កុំព្យាយាមពន្លត់ភ្លើងឆេះព្រៃដោយខ្លួនឯង។ សូមទុកឱ្យអ្នកដែលបានបណ្តុះបណ្តាល។
- ប្រាប់អ្នកនៅជិត និងជូនដំណឹងអាជ្ញាធរមូលដ្ឋានអំពីទីតាំង។

## ការពារខ្លួនពីផ្សែង
- ចូលក្នុងអគារ បើកន្លែងនោះមានសុវត្ថិភាព ហើយបិទទ្វារ និងបង្អួច។
- ម៉ាស់ N95 ដែលពាក់ជិតល្អ អាចកាត់បន្ថយភាគល្អិតផ្សែង។ ម៉ាស់ក្រណាត់ការពារបានតិចជាងច្រើន។
- ជួយកុមារ មនុស្សចាស់ ស្ត្រីមានផ្ទៃពោះ និងអ្នកមានជំងឺហឺត ឬបេះដូងជាមុន។
- ស្វែងរកជំនួយវេជ្ជសាស្ត្រ បើពិបាកដកដង្ហើម ឈឺទ្រូង ឬវង្វេងវង្វាន់។

## បើអ្នកត្រូវជម្លៀស
- ចាកចេញឱ្យបានឆាប់។ កុំរង់ចាំរហូតដល់ឃើញអណ្តាតភ្លើង។
- ធ្វើតាមផ្លូវដែលអាជ្ញាធរមូលដ្ឋានណែនាំ ហើយនៅឱ្យឆ្ងាយពីផ្សែង។
- ភ្លើងតែងរាលដាលលឿនឡើងទៅលើជម្រាល ដូច្នេះកុំឡើងលើជម្រាលដែលនៅខាងលើភ្លើង។
- ត្រឡប់មកវិញតែពេលអាជ្ញាធរអនុញ្ញាត។""",
    },
    {
        "slug": "emergency-preparation", "category": "education", "icon": "🎒",
        "title_en": "Emergency Preparation", "title_km": "ការត្រៀមខ្លួនសម្រាប់គ្រាអាសន្ន",
        "content_en": """Prepare before the dry season. In an emergency you may have only a few minutes.

## Emergency bag
- Drinking water and food that does not spoil
- Daily medicine and a first-aid kit
- Torch, spare batteries and a charged power bank
- Masks, strong shoes and long clothes
- ID cards, important papers and some cash, in a waterproof bag
- Things a baby, older person or person with a disability needs

## Family plan
- Choose two meeting places: one near home and one outside the village.
- Write down important phone numbers on paper.
- Decide who will help children, older people and animals.

## Plan to leave safely
- Know at least two ways out of your village.
- Keep your motorbike or car ready and fuelled in the dry season.
- Practise the plan together.

## Local information to write down
- Village chief and commune office
- Nearest health centre
- Emergency numbers: 118 fire, 119 ambulance, 117 police
! Emergency services may take longer to arrive in remote areas. Also keep your local authority's direct number.""",
        "content_km": """សូមត្រៀមខ្លួនមុនរដូវប្រាំង។ ក្នុងគ្រាអាសន្ន អ្នកអាចមានពេលតែពីរបីនាទីប៉ុណ្ណោះ។

## កាបូបសង្គ្រោះបន្ទាន់
- ទឹកស្អាត និងអាហារដែលមិនងាយខូច
- ថ្នាំប្រើប្រចាំថ្ងៃ និងប្រអប់សង្គ្រោះបឋម
- ពិល ថ្មបម្រុង និងថ្មសាកបម្រុងដែលសាកពេញ
- ម៉ាស់ ស្បែកជើងរឹងមាំ និងសម្លៀកបំពាក់វែង
- អត្តសញ្ញាណប័ណ្ណ ឯកសារសំខាន់ៗ និងលុយបន្តិចបន្តួច ដាក់ក្នុងថង់មិនជ្រាបទឹក
- របស់ចាំបាច់សម្រាប់ទារក មនុស្សចាស់ ឬជនមានពិការភាព

## ផែនការគ្រួសារ
- ជ្រើសរើសកន្លែងជួបជុំពីរ៖ មួយនៅជិតផ្ទះ និងមួយនៅក្រៅភូមិ។
- សរសេរលេខទូរសព្ទសំខាន់ៗលើក្រដាស។
- កំណត់អ្នកដែលត្រូវជួយកុមារ មនុស្សចាស់ និងសត្វចិញ្ចឹម។

## ផែនការជម្លៀសដោយសុវត្ថិភាព
- ស្គាល់ផ្លូវចេញពីភូមិយ៉ាងតិចពីរ។
- ត្រៀមម៉ូតូ ឬរថយន្ត និងប្រេងឱ្យរួចរាល់នៅរដូវប្រាំង។
- អនុវត្តផែនការជាមួយគ្នា។

## ព័ត៌មានមូលដ្ឋានដែលត្រូវកត់ទុក
- មេភូមិ និងសាលាឃុំ
- មណ្ឌលសុខភាពដែលនៅជិតបំផុត
- លេខសង្គ្រោះបន្ទាន់៖ 118 ពន្លត់អគ្គិភ័យ 119 រថយន្តសង្គ្រោះ 117 នគរបាល
! នៅតំបន់ដាច់ស្រយាល ជំនួយអាចមកដល់យឺត។ សូមរក្សាទុកលេខផ្ទាល់របស់អាជ្ញាធរមូលដ្ឋានផងដែរ។""",
    },
    {
        "slug": "reporting-guidelines", "category": "reporting", "icon": "💡",
        "title_en": "Reporting Guidelines", "title_km": "ការណែនាំអំពីការរាយការណ៍",
        "content_en": """A clear observation helps our team understand what you saw.
! Never go closer to a fire to get a photo or a location. Move to a safe place first.

## What to describe
- Where: province, district, village and a landmark such as a river, road or pagoda
- When: the date and time you saw it
- What: smoke, flames or burnt plants, and roughly how large the area was
- Direction: where the smoke was moving

## Write only what you know
- Say what you saw, not what you guess. For example: "grey smoke behind the hill".
- Do not name or blame a person.
- Do not include other people's faces, names or phone numbers.

## Why details matter
Exact details help the team compare your observation with satellite data and avoid mistakes.

## This is not an emergency call
- An observation here does not contact the fire service or any other responder.
- Every observation starts as "Unverified" and is not shown to the public.
- In an emergency call 118, or contact your local authority directly.""",
        "content_km": """ការសង្កេតច្បាស់លាស់ជួយក្រុមការងារយើងយល់ពីអ្វីដែលអ្នកបានឃើញ។
! កុំចូលទៅជិតភ្លើងដើម្បីថតរូប ឬយកទីតាំង។ សូមទៅកន្លែងមានសុវត្ថិភាពជាមុនសិន។

## អ្វីដែលត្រូវរៀបរាប់
- កន្លែងណា៖ ខេត្ត ស្រុក ភូមិ និងចំណុចសម្គាល់ ដូចជាទន្លេ ផ្លូវ ឬវត្ត
- ពេលណា៖ កាលបរិច្ឆេទ និងម៉ោងដែលអ្នកបានឃើញ
- អ្វី៖ ផ្សែង អណ្តាតភ្លើង ឬរុក្ខជាតិដែលបានឆេះ និងទំហំប្រហែល
- ទិសដៅ៖ ផ្សែងកំពុងទៅទិសណា

## សរសេរតែអ្វីដែលអ្នកដឹង
- ប្រាប់អ្វីដែលអ្នកបានឃើញ មិនមែនអ្វីដែលអ្នកស្មាន។ ឧទាហរណ៍៖ «ផ្សែងពណ៌ប្រផេះនៅក្រោយភ្នំ»។
- កុំដាក់ឈ្មោះ ឬចោទប្រកាន់នរណាម្នាក់។
- កុំដាក់មុខ ឈ្មោះ ឬលេខទូរសព្ទរបស់អ្នកដទៃ។

## ហេតុអ្វីព័ត៌មានលម្អិតសំខាន់?
ព័ត៌មានច្បាស់លាស់ជួយក្រុមការងារប្រៀបធៀបការសង្កេតរបស់អ្នកជាមួយទិន្នន័យផ្កាយរណប និងកាត់បន្ថយកំហុស។

## នេះមិនមែនជាការហៅសង្គ្រោះបន្ទាន់ទេ
- ការផ្ញើការសង្កេតនៅទីនេះ មិនទាក់ទងទៅអ្នកពន្លត់អគ្គិភ័យ ឬអ្នកសង្គ្រោះណាម្នាក់ទេ។
- ការសង្កេតទាំងអស់ចាប់ផ្តើមជា «មិនទាន់ផ្ទៀងផ្ទាត់» ហើយមិនបង្ហាញជាសាធារណៈទេ។
- ក្នុងគ្រាអាសន្ន សូមហៅ 118 ឬទាក់ទងអាជ្ញាធរមូលដ្ឋានដោយផ្ទាល់។""",
    },
]


def _q(en, km, opts, correct, why_en, why_km):
    return {"question_en": en, "question_km": km, "options_en": [o[0] for o in opts],
            "options_km": [o[1] for o in opts], "correct_index": correct,
            "explanation_en": why_en, "explanation_km": why_km}


QUESTIONS: List[Dict[str, Any]] = [
    _q("What does a satellite hotspot tell you?", "តើចំណុចក្តៅពីផ្កាយរណបប្រាប់អ្វីដល់អ្នក?",
       [("A fire has been officially confirmed", "ភ្លើងត្រូវបានបញ្ជាក់ជាផ្លូវការ"),
        ("Strong heat was seen and may be a fire", "បានឃើញកម្តៅខ្លាំង ដែលអាចជាភ្លើង"),
        ("It will rain in that place soon", "នឹងមានភ្លៀងនៅកន្លែងនោះឆាប់ៗ"),
        ("The forest there is fully protected", "ព្រៃនៅទីនោះត្រូវបានការពារទាំងស្រុង")], 1,
       "A hotspot is a possible fire. People must check on the ground before it is confirmed.",
       "ចំណុចក្តៅអាចជាភ្លើង។ ត្រូវមានមនុស្សពិនិត្យនៅទីតាំងជាមុនសិន ទើបអាចបញ្ជាក់បាន។"),
    _q("You see a wildfire near the road. What should you do first?", "អ្នកឃើញភ្លើងឆេះព្រៃនៅជិតផ្លូវ។ តើត្រូវធ្វើអ្វីជាមុនគេ?",
       [("Go closer and take a clear photo", "ចូលទៅជិត ហើយថតរូបឱ្យច្បាស់"),
        ("Try to put it out with branches", "ព្យាយាមពន្លត់ដោយមែកឈើ"),
        ("Move away, then call for help", "ចាកចេញឱ្យឆ្ងាយ រួចហៅជំនួយ"),
        ("Wait to see if it becomes bigger", "រង់ចាំមើលថាវាឆេះធំឬអត់")], 2,
       "Your safety comes first. Move away from fire and smoke, then call 118 or local authorities.",
       "សុវត្ថិភាពរបស់អ្នកមកមុនគេ។ ចាកចេញពីភ្លើង និងផ្សែង រួចហៅ 118 ឬអាជ្ញាធរមូលដ្ឋាន។"),
    _q("When are most fires seen in Cambodia?", "តើនៅកម្ពុជា គេឃើញភ្លើងច្រើនបំផុតនៅពេលណា?",
       [("In the dry season", "នៅរដូវប្រាំង"),
        ("In the rainy season", "នៅរដូវវស្សា"),
        ("The same in every month", "ដូចគ្នារាល់ខែ")], 0,
       "In the dry season, roughly November to April, leaves and grass are dry and burn easily.",
       "នៅរដូវប្រាំង ប្រហែលពីខែវិច្ឆិកាដល់ខែមេសា ស្លឹកឈើ និងស្មៅស្ងួត ហើយងាយឆេះ។"),
    _q("How do you finish with a campfire safely?", "តើត្រូវបញ្ចប់ភ្លើងបោះតង់ដោយសុវត្ថិភាពដូចម្តេច?",
       [("Leave it, because it will stop alone", "ទុកវាចោល ព្រោះវានឹងរលត់ខ្លួនឯង"),
        ("Cover it with dry leaves", "គ្របវាដោយស្លឹកឈើស្ងួត"),
        ("Add water and stir until it is cold", "ចាក់ទឹក ហើយកូររហូតដល់ត្រជាក់"),
        ("Let the wind blow the ashes away", "ឱ្យខ្យល់បក់ផេះចេញ")], 2,
       "Hot ashes can start a new fire hours later. Make sure everything is cold before you leave.",
       "ផេះក្តៅអាចបង្កភ្លើងថ្មីនៅប៉ុន្មានម៉ោងក្រោយ។ ត្រូវប្រាកដថាអ្វីៗត្រជាក់អស់មុនចាកចេញ។"),
    _q("How does wind change a fire?", "តើខ្យល់ធ្វើឱ្យភ្លើងប្រែប្រួលដូចម្តេច?",
       [("It always puts the fire out", "វាតែងតែពន្លត់ភ្លើង"),
        ("It spreads the fire and carries sparks", "វាធ្វើឱ្យភ្លើងរាលដាល និងនាំផ្កាភ្លើង"),
        ("It has no effect on a forest fire", "វាគ្មានឥទ្ធិពលលើភ្លើងឆេះព្រៃទេ")], 1,
       "Wind gives a fire more air, pushes it forward and can carry sparks to new places.",
       "ខ្យល់ផ្តល់ខ្យល់អាកាសដល់ភ្លើង រុញវាទៅមុខ និងអាចនាំផ្កាភ្លើងទៅកន្លែងថ្មី។"),
    _q("The map shows no hotspots near you. What does that mean?", "ផែនទីមិនបង្ហាញចំណុចក្តៅនៅជិតអ្នក។ តើមានន័យដូចម្តេច?",
       [("There is certainly no fire nearby", "ប្រាកដជាគ្មានភ្លើងនៅជិតទេ"),
        ("It is now fine to burn farmland", "ឥឡូវអាចដុតដីចម្ការបាន"),
        ("The satellites stopped working", "ផ្កាយរណបឈប់ដំណើរការ"),
        ("A fire could still have been missed", "នៅតែអាចមានភ្លើងដែលមើលរំលង")], 3,
       "Clouds, trees and the time between satellite passes can hide a fire. Trust what you see around you too.",
       "ពពក ដើមឈើ និងពេលចន្លោះការឆ្លងកាត់របស់ផ្កាយរណប អាចធ្វើឱ្យមើលមិនឃើញភ្លើង។ សូមសង្កេតជុំវិញខ្លួនអ្នកផងដែរ។"),
    _q("Which number is for the fire service in Cambodia?", "តើលេខណាសម្រាប់ហៅអ្នកពន្លត់អគ្គិភ័យនៅកម្ពុជា?",
       [("117", "117"), ("118", "118"), ("119", "119")], 1,
       "118 is the fire service, 119 is ambulance and 117 is police.",
       "118 គឺពន្លត់អគ្គិភ័យ 119 គឺរថយន្តសង្គ្រោះ និង 117 គឺនគរបាល។"),
    _q("What happens when you send an observation in this app?", "តើមានអ្វីកើតឡើងពេលអ្នកផ្ញើការសង្កេតក្នុងកម្មវិធីនេះ?",
       [("Our team reviews it as unverified", "ក្រុមការងារពិនិត្យវា ដោយចាត់ទុកថាមិនទាន់ផ្ទៀងផ្ទាត់"),
        ("Firefighters are sent immediately", "អ្នកពន្លត់អគ្គិភ័យត្រូវបានបញ្ជូនភ្លាមៗ"),
        ("It becomes a public fire warning", "វាក្លាយជាការព្រមានភ្លើងជាសាធារណៈ")], 0,
       "An observation does not contact emergency responders. In danger, call 118.",
       "ការសង្កេតមិនទាក់ទងទៅអ្នកសង្គ្រោះបន្ទាន់ទេ។ បើមានគ្រោះថ្នាក់ សូមហៅ 118។"),
]

# Added later: migration 0016 inserts these into quizzes that already exist; new installs get them from QUESTIONS.
EXTRA_QUESTIONS: List[Dict[str, Any]] = [
    _q("Your clothes catch fire. What should you do?", "សម្លៀកបំពាក់របស់អ្នកឆេះ។ តើត្រូវធ្វើអ្វី?",
       [("Run fast to find water", "រត់ឱ្យលឿនដើម្បីរកទឹក"),
        ("Stop, drop to the ground and roll", "ឈប់ ទម្លាក់ខ្លួនលើដី ហើយរមៀល"),
        ("Wave your arms to blow it out", "គ្រវីដៃដើម្បីផ្លុំឱ្យរលត់")], 1,
       "Running gives the flames more air. Stop, drop and roll to smother them.",
       "ការរត់ធ្វើឱ្យអណ្តាតភ្លើងទទួលបានខ្យល់កាន់តែច្រើន។ ត្រូវឈប់ ទម្លាក់ខ្លួនលើដី ហើយរមៀល ដើម្បីពន្លត់វា។"),
    _q("Thick smoke is coming toward you. What should you do?", "ផ្សែងក្រាស់កំពុងមករកអ្នក។ តើត្រូវធ្វើអ្វី?",
       [("Breathe deeply and keep working", "ដកដង្ហើមវែងៗ ហើយបន្តធ្វើការ"),
        ("Climb a tall tree to see better", "ឡើងដើមឈើខ្ពស់ដើម្បីមើលឱ្យច្បាស់"),
        ("Cover your nose and mouth and move away", "បិទច្រមុះ និងមាត់ ហើយចាកចេញ")], 2,
       "Smoke hurts your lungs. A cloth helps a little, but moving away from the smoke matters most.",
       "ផ្សែងធ្វើឱ្យខូចសួត។ ក្រណាត់ជួយបានបន្តិច ប៉ុន្តែការចាកចេញពីផ្សែងសំខាន់ជាងគេ។"),
    _q("Why is burning rubbish on a dry, windy day dangerous?", "ហេតុអ្វីការដុតសំរាមនៅថ្ងៃស្ងួត និងមានខ្យល់ខ្លាំង មានគ្រោះថ្នាក់?",
       [("Sparks can fly and start a wildfire", "ផ្កាភ្លើងអាចហើរ ហើយបង្កភ្លើងឆេះព្រៃ"),
        ("It makes the soil better", "វាធ្វើឱ្យដីល្អជាងមុន"),
        ("It is not dangerous at all", "វាមិនមានគ្រោះថ្នាក់អ្វីទេ")], 0,
       "Wind carries sparks far away, where they can light dry grass and leaves.",
       "ខ្យល់នាំផ្កាភ្លើងទៅឆ្ងាយ ដែលវាអាចឆេះស្មៅ និងស្លឹកឈើស្ងួត។"),
    _q("Which of these burns most easily?", "តើមួយណាក្នុងចំណោមទាំងនេះ ងាយឆេះជាងគេ?",
       [("Wet green leaves", "ស្លឹកឈើខៀវសើម"),
        ("Dry grass and fallen leaves", "ស្មៅស្ងួត និងស្លឹកឈើជ្រុះ"),
        ("Stones and sand", "ថ្ម និងខ្សាច់")], 1,
       "Dry grass and leaves catch fire very quickly. Keep them away from homes and campfires.",
       "ស្មៅ និងស្លឹកឈើស្ងួតឆេះយ៉ាងលឿន។ ត្រូវទុកវាឱ្យឆ្ងាយពីផ្ទះ និងភ្លើងបោះតង់។"),
    _q("Which satellites does PreyLang-AI use to find fires?", "តើ PreyLang-AI ប្រើផ្កាយរណបណាដើម្បីរកភ្លើង?",
       [("Mobile phone towers", "បង្គោលទូរស័ព្ទ"),
        ("Weather balloons", "បាឡុងអាកាសធាតុ"),
        ("NASA's NOAA-20 and NOAA-21", "NOAA-20 និង NOAA-21 របស់ NASA")], 2,
       "NOAA-20 and NOAA-21 carry the VIIRS sensor, which sees strong heat from space.",
       "NOAA-20 និង NOAA-21 មានឧបករណ៍ VIIRS ដែលអាចមើលឃើញកម្តៅខ្លាំងពីលំហ។"),
    _q("Why are forests like Prey Lang important?", "ហេតុអ្វីព្រៃឈើដូចជាព្រៃឡង់ មានសារៈសំខាន់?",
       [("They are home to wildlife and keep water and air clean", "ជាជម្រករបស់សត្វព្រៃ ហើយរក្សាទឹក និងខ្យល់ឱ្យស្អាត"),
        ("They have no value to people", "វាគ្មានតម្លៃសម្រាប់មនុស្សទេ"),
        ("They cause floods", "វាបង្កឱ្យមានទឹកជំនន់")], 0,
       "Forests give food, medicine and clean water to many families, and shelter rare animals.",
       "ព្រៃឈើផ្តល់ចំណីអាហារ ឱសថ និងទឹកស្អាតដល់គ្រួសារជាច្រើន ហើយជាជម្រកសត្វកម្រ។"),
    _q("A fire blocks your road home. What should you do?", "ភ្លើងបិទផ្លូវទៅផ្ទះរបស់អ្នក។ តើត្រូវធ្វើអ្វី?",
       [("Drive or run through it quickly", "បើកបរ ឬរត់កាត់វាឱ្យលឿន"),
        ("Find another safe way and call for help", "រកផ្លូវផ្សេងដែលមានសុវត្ថិភាព ហើយហៅជំនួយ"),
        ("Hide in dry bushes nearby", "លាក់ខ្លួនក្នុងគុម្ពោតស្ងួតក្បែរនោះ")], 1,
       "Never go through a fire. Move away from fire and smoke and call 118.",
       "កុំឆ្លងកាត់ភ្លើងជាដាច់ខាត។ ចាកចេញពីភ្លើង និងផ្សែង ហើយហៅ 118។"),
    _q("What makes a fire report most useful?", "តើអ្វីធ្វើឱ្យរបាយការណ៍ភ្លើងមានប្រយោជន៍ជាងគេ?",
       [("The exact place and time, sent from a safe distance", "ទីតាំង និងពេលវេលាច្បាស់លាស់ ផ្ញើពីចម្ងាយសុវត្ថិភាព"),
        ("A close-up photo taken next to the flames", "រូបថតជិតៗ ថតក្បែរអណ្តាតភ្លើង"),
        ("Only the word \"fire\"", "តែពាក្យ «ភ្លើង» ប៉ុណ្ណោះ")], 0,
       "Rangers need to know where and when. Your safety comes before any photo.",
       "ឆ្មាំព្រៃត្រូវដឹងទីកន្លែង និងពេលវេលា។ សុវត្ថិភាពរបស់អ្នកសំខាន់ជាងរូបថត។"),
    _q("When do fires usually spread fastest?", "តើភ្លើងជាធម្មតារាលដាលលឿនបំផុតនៅពេលណា?",
       [("At sunrise, when the air is cool", "ពេលថ្ងៃរះ ពេលខ្យល់ត្រជាក់"),
        ("At midnight", "ពេលកណ្តាលអធ្រាត្រ"),
        ("In the afternoon, when it is hot, dry and windy", "ពេលរសៀល ពេលក្តៅ ស្ងួត និងមានខ្យល់")], 2,
       "Afternoon heat dries plants and the wind is often stronger, so fires grow faster.",
       "កម្តៅពេលរសៀលធ្វើឱ្យរុក្ខជាតិស្ងួត ហើយខ្យល់ច្រើនតែខ្លាំងជាង ដូច្នេះភ្លើងរាលដាលលឿន។"),
    _q("Before burning farm waste, what should you do?", "មុនពេលដុតកាកសំណល់កសិកម្ម តើត្រូវធ្វើអ្វី?",
       [("Burn on the windiest day so it finishes fast", "ដុតនៅថ្ងៃមានខ្យល់ខ្លាំងបំផុត ដើម្បីឱ្យឆាប់ចប់"),
        ("Check the wind is calm, clear a firebreak and keep water nearby", "ពិនិត្យថាខ្យល់ស្ងប់ សម្អាតខ្សែការពារភ្លើង និងត្រៀមទឹកនៅក្បែរ"),
        ("Light it and leave", "ដុតហើយចាកចេញ")], 1,
       "Follow local rules, stay until the fire is completely out and never burn when it is windy.",
       "ត្រូវគោរពច្បាប់មូលដ្ឋាន នៅចាំរហូតដល់ភ្លើងរលត់ទាំងស្រុង ហើយកុំដុតពេលមានខ្យល់។"),
    _q("A fire can burn under the ground in roots and dead plants. How long can it keep going?", "ភ្លើងអាចឆេះនៅក្រោមដី ក្នុងឫសឈើ និងរុក្ខជាតិងាប់។ តើវាអាចឆេះបានយូរប៉ុណ្ណា?",
       [("Only a few seconds", "តែប៉ុន្មានវិនាទីប៉ុណ្ណោះ"),
        ("For days or even longer", "ច្រើនថ្ងៃ ឬយូរជាងនេះ"),
        ("It cannot burn under the ground", "វាមិនអាចឆេះនៅក្រោមដីបានទេ")], 1,
       "Hidden fires can smoulder for a long time and flare up again. Check the ground is cold.",
       "ភ្លើងលាក់កំបាំងអាចឆេះយឺតៗយូរ ហើយឆេះឡើងវិញ។ ត្រូវពិនិត្យថាដីត្រជាក់។"),
    _q("What does the \"chance of fire tomorrow\" on the map mean?", "តើ «ឱកាសភ្លើងនៅថ្ងៃស្អែក» នៅលើផែនទី មានន័យដូចម្តេច?",
       [("A fire will surely happen there", "ប្រាកដជាមានភ្លើងនៅទីនោះ"),
        ("The fire there is already out", "ភ្លើងនៅទីនោះបានរលត់ហើយ"),
        ("An AI estimate, not a promise", "ការប៉ាន់ស្មានដោយ AI មិនមែនជាការធានាទេ")], 2,
       "The model learns from past fires and weather. It helps plan patrols but can be wrong.",
       "ម៉ូដែលរៀនពីភ្លើង និងអាកាសធាតុកន្លងមក។ វាជួយរៀបចំការល្បាត ប៉ុន្តែអាចខុសបាន។"),
]
QUESTIONS += EXTRA_QUESTIONS


def seed_mini_content(db: Session) -> None:
    """Fill empty lesson / question tables. Never changes existing rows."""
    if db.query(MiniLesson.id).first() is None:
        for i, row in enumerate(LESSONS):
            db.add(MiniLesson(**row, sort=i * 10, published=True))
    if db.query(MiniQuizQuestion.id).first() is None:
        for i, row in enumerate(QUESTIONS):
            db.add(MiniQuizQuestion(**row, sort=i * 10, published=True))
    db.commit()
