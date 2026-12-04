import BrandLogo from '../../Components/BrandLogo/BrandLogo';
import { createElement } from 'react';
const nodes={"SlidersHorizontal":[["path",{"d":"M10 5H3","key":"1qgfaw"}],["path",{"d":"M12 19H3","key":"yhmn1j"}],["path",{"d":"M14 3v4","key":"1sua03"}],["path",{"d":"M16 17v4","key":"1q0r14"}],["path",{"d":"M21 12h-9","key":"1o4lsq"}],["path",{"d":"M21 19h-5","key":"1rlt1p"}],["path",{"d":"M21 5h-7","key":"1oszz2"}],["path",{"d":"M8 10v4","key":"tgpxqk"}],["path",{"d":"M8 12H3","key":"a7s4jb"}]],"ArrowDown":[["path",{"d":"M12 5v14","key":"s699le"}],["path",{"d":"m19 12-7 7-7-7","key":"1idqje"}]]};
function icon(name){return function HomeIcon({size=24,strokeWidth=2,...props}){return createElement('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth,strokeLinecap:'round',strokeLinejoin:'round',...props},nodes[name].map(([tag,attrs],index)=>createElement(tag,{...attrs,key:index})));};}
export const SlidersHorizontal=icon('SlidersHorizontal');
export const ArrowDown=icon('ArrowDown');
export function BrandMark(props){return <BrandLogo variant="icon" linked={false} alt="" {...props} />;}
