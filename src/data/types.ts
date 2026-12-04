import type {RoomShape,ExtraMeasure} from '../core/room';
import type {EstimateItem,Adjustment,Rounding,PlanCosts} from '../core/estimate';
import type {TxType} from '../core/finance';
import type {DrawingModel} from '../core/drawing';
import type {CalcResult,Inputs,Norms} from '../core/calc';
import type {MetricKey} from '../core/room';
import type {RoomWork} from '../core/works';
export const SCHEMA_VERSION=1;
export interface Base{id:string;createdAt:number;updatedAt:number;deletedAt?:number|null}
export const PROJECT_TYPES=['Квартира','Частный дом','Гараж','Коммерческое помещение','Отдельная комната','Крыша','Лестница','Фасад','Земельный участок','Произвольный объект'];
export const PROJECT_STATUS=['Замер','Смета','В работе','Завершён','Пауза'];
export interface Project extends Base{name:string;type:string;address:string;client:string;phone:string;startDate:string;status:string;notes:string}
export interface Room extends Base,RoomShape{projectId:string;floor:string;name:string;polyMode:'vertices'|'walk'|'template';walk:{len:number;turn:number}[];template?:{kind:string;params:Record<string,number>};extras:ExtraMeasure[];drawingId?:string|null;faceKey?:string|null;works?:RoomWork[]}
export type EstimateStatus='draft'|'approved';
export interface Estimate extends Base{projectId:string;name:string;number:string;status:EstimateStatus;approvedAt?:number|null;items:EstimateItem[];adjustments:Adjustment[];rounding:Rounding;includeMaterials:boolean;minCharge:number;terms:string;notes:string;planCosts:PlanCosts}
export interface PriceItem extends Base{category:string;name:string;unit:string;price:number;kind:'work'|'material';metric?:MetricKey|null;coef:number;isExtra:boolean;builtin?:boolean}
export interface Drawing extends Base{projectId:string|null;name:string;mode:string;model:DrawingModel;versions:{id:string;name:string;at:number;model:DrawingModel}[]}
export interface CalcRun extends Base{projectId:string|null;roomId?:string|null;calcId:string;title:string;inputs:Inputs;norms:Norms;result:CalcResult}
export interface Tx extends Base{projectId:string;type:TxType;amount:number;date:string;note:string}
export interface Photo extends Base{projectId:string;roomId?:string|null;stage:'before'|'process'|'result'|'problem';note:string;blob:Blob;marks:PhotoMark[];calibrated:boolean}
export type PhotoMark={id:string;x1:number;y1:number;x2:number;y2:number;label:string};
export interface Note extends Base{projectId:string;text:string}
export interface DocRecord extends Base{projectId:string;type:string;number:string;title:string;date:string;blob:Blob;estimateId?:string|null}
export interface Profile{name:string;phone:string;email:string;logo?:string|null;terms:string;minCharge:number}
export interface Settings{id:'main';lang:'ru'|'uk';profile:Profile;normOverrides:Record<string,Norms>;lastBackupAt:number|null;docCounter:number;schemaVersion:number;catalogSeeded:boolean;iosWarnDismissedAt?:number|null}
