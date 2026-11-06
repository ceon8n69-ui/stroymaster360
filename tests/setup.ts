import 'fake-indexeddb/auto';
import {readFileSync} from 'node:fs';
import {setFontLoader} from '../src/docs/pdf';
setFontLoader(async()=>({regular:readFileSync('public/fonts/Onest_400Regular.ttf'),bold:readFileSync('public/fonts/Onest_600SemiBold.ttf')}));
