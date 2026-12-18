import React, { useState } from 'react'
import { Building2, Smartphone, Wallet, Coins, Trash2, TrendingUp, AlertCircle } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card'
import { Button } from '../ui/button'
import { Account, useDeleteAccountMutation } from '../../../infrastructure/api/accountApi'
import { useAuth } from '../../../application/context/AuthContext'
import { canWriteAccounts } from '../../../shared/utils/permissions'

interface AccountCardProps {
  account: Account
}

const typeIcons = {
  BANK: Building2,
  MOBILE_MONEY: Smartphone,
  CASH: Wallet,
  OTHER: Coins,
}

const typeLabels = {
  BANK: 'Banque',
  MOBILE_MONEY: 'Mobile Money',
  CASH: 'Espèces',
  OTHER: 'Autre',
}

export const AccountCard: React.FC<AccountCardProps> = ({ account }) => {
  const { user } = useAuth()
  const canDelete = canWriteAccounts(user?.role)
  const [deleteAccount, { isLoading }] = useDeleteAccountMutation()
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const Icon = typeIcons[account.type] || Coins

  const handleDelete = async () => {
    setDeleteError(null)
    if (confirm(`Êtes-vous sûr de vouloir supprimer le compte "${account.name}" ?`)) {
      try {
        await deleteAccount(account.id).unwrap()
      } catch (err: any) {
        const msg = err?.data?.error || err?.error || 'Erreur lors de la suppression.'
        setDeleteError(msg)
      }
    }
  }

  return (
    <Card className="glass relative group hover:scale-[1.02] transition-all duration-300">
      <CardHeader className="pb-2 flex flex-row items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-white/5 text-muted-foreground group-hover:text-flow transition-colors">
            <Icon size={20} />
          </div>
          <div>
            <CardTitle className="text-lg font-bold">{account.name}</CardTitle>
            <p className="text-xs text-muted-foreground">
              {typeLabels[account.type]} • {account.currency}
            </p>
          </div>
        </div>
        {canDelete && <Button
          variant="ghost"
          size="sm"
          onClick={handleDelete}
          disabled={isLoading}
          className="text-muted-foreground hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
        >
          <Trash2 size={16} />
        </Button>}
      </CardHeader>
      <CardContent>
        <div className="space-y-1">
          <div className="text-2xl font-bold tracking-tight">
            {new Intl.NumberFormat('fr-FR').format(Number(account.balance))} {account.currency}
          </div>
          <div className="flex items-center gap-1 text-xs">
            <TrendingUp size={12} className="text-green-500" />
            <span className="text-muted-foreground">En progression</span>
          </div>
        </div>
        {deleteError && (
          <div className="mt-3 flex items-start gap-2 rounded-lg bg-red-500/10 border border-red-500/20 px-3 py-2 text-xs text-red-400">
            <AlertCircle size={13} className="mt-0.5 shrink-0" />
            <span>{deleteError}</span>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
