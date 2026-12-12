import {
  Activity, AddSquare, Buildings, Category2, ClipboardTick, Data, DocumentDownload, DocumentText, DocumentUpload, Driver,
  Filter, Global, Import, Judge, Key, Layer, MessageRemove, People, Personalcard, Profile, Profile2User, SecurityUser,
  Setting2, Setting3, Setting4, Shop, ShieldTick, Sms, SmsTracking, Tag, TaskSquare, TickSquare, UserOctagon,
} from "iconsax-react"

/**
 * Icons of the left rail. Iconsax "Bulk" (two tones of the current colour,
 * as in the reference): grey, orange when active. Help is drawn here in the
 * same style. Sized by md.css.
 */
type P = React.SVGProps<SVGSVGElement>

const base = { viewBox: "0 0 24 24", fill: "currentColor", "aria-hidden": true } as const
const SOFT = 0.38
export const bulk = (Icon: typeof Category2) => {
  function RailIcon(p: P) {
    return <Icon variant="Bulk" color="currentColor" aria-hidden="true" className={p.className} />
  }
  return RailIcon
}

export const DashboardIcon = bulk(Category2)
export const ListsIcon = bulk(DocumentText)
export const ContactsIcon = bulk(Personalcard)
export const AudiencesIcon = bulk(Profile2User)
export const ValidationIcon = bulk(ShieldTick)
export const DnsIcon = bulk(Global)
export const ServersIcon = bulk(Driver)
export const UsersIcon = bulk(People)
export const AdminIcon = bulk(SecurityUser)
export const SettingsIcon = bulk(Setting2)

/**
 * The second sidebars' page icons: the same Iconsax "Bulk" style as the rail
 * (two tones of the current colour; orange when the page is open).
 */
export const PAGE_ICONS = {
  import: bulk(DocumentUpload),
  contacts: bulk(Personalcard),
  brands: bulk(Shop),
  consent: bulk(TickSquare),
  doNotEmail: bulk(MessageRemove),
  tags: bulk(Tag),
  segments: bulk(Filter),
  audienceBuilder: bulk(Setting4),
  exports: bulk(DocumentDownload),
  sendingRules: bulk(Judge),
  lists: bulk(TaskSquare),
  checkOne: bulk(SmsTracking),
  bulkValidation: bulk(Layer),
  results: bulk(ClipboardTick),
  listStatus: bulk(Activity),
  domains: bulk(Global),
  namecheap: bulk(Key),
  add: bulk(AddSquare),
  servers: bulk(Driver),
  mtaList: bulk(Sms),
  mtaManager: bulk(Setting3),
  installMta: bulk(Import),
  users: bulk(UserOctagon),
  activityLog: bulk(DocumentText),
  backups: bulk(Data),
  workspaces: bulk(Buildings),
  general: bulk(Setting3),
  account: bulk(Profile),
  security: bulk(ShieldTick),
  dev: bulk(Category2),
}


export function HelpIcon(p: P) {
  return (
    <svg {...base} {...p}>
      <circle opacity={SOFT} cx="12" cy="12" r="9.5" />
      <path d="M12 6.5c-2 0-3.6 1.3-3.8 3.1a1 1 0 0 0 2 .3c.1-.8.8-1.4 1.8-1.4s1.8.7 1.8 1.5c0 .7-.3 1-1.1 1.5-1 .6-1.7 1.3-1.7 2.6v.3a1 1 0 0 0 2 0v-.3c0-.5.2-.7.9-1.1 1-.6 1.9-1.4 1.9-3 0-2-1.7-3.5-3.8-3.5Z" />
      <circle cx="12" cy="17.2" r="1.2" />
    </svg>
  )
}
